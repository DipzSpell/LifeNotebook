package com.lifetracker.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Talks to the habit sheet while the app is closed: soon after a widget tap,
 * and about once an hour. It sends the taps and refreshes the widgets with what
 * the sheet says. The app does the full sync when it opens (src/lib/sheetSync.js).
 */
public class SheetSyncJob extends JobService {

    private static final int SOON = 7101;
    private static final int HOURLY = 7102;
    private static final long HOUR = 60 * 60_000L;

    private volatile Thread worker;

    /** Starts or stops the hourly run, to match whether a sheet is connected. */
    static void keepScheduled(Context context, boolean connected) {
        JobScheduler jobs = context.getSystemService(JobScheduler.class);
        if (!connected) {
            jobs.cancel(SOON);
            jobs.cancel(HOURLY);
        } else if (jobs.getPendingJob(HOURLY) == null) {
            jobs.schedule(job(context, HOURLY).setPeriodic(HOUR).setPersisted(true).build());
        }
    }

    /** A few taps in a row go together: each one starts the wait again. */
    static void runSoon(Context context) {
        if (WidgetStore.sheet(context) == null) return;
        context.getSystemService(JobScheduler.class)
            .schedule(job(context, SOON).setMinimumLatency(3_000).setPersisted(true).build());
    }

    private static JobInfo.Builder job(Context context, int id) {
        return new JobInfo.Builder(id, new ComponentName(context, SheetSyncJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        worker = new Thread(() -> {
            boolean retry = false;
            try {
                sync(this);
            } catch (IOException e) {
                Log.w("SheetSyncJob", "Sheet not reached: " + e.getMessage());
                retry = true;
            } catch (JSONException e) {
                Log.w("SheetSyncJob", "Unexpected answer from the sheet"); // trying again won't help
            }
            if (!Thread.currentThread().isInterrupted()) jobFinished(params, retry);
        });
        worker.start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        if (worker != null) worker.interrupt();
        return true; // run it again: sending a tap twice does no harm
    }

    private static void sync(Context context) throws IOException, JSONException {
        JSONObject sheet = WidgetStore.sheet(context);
        if (sheet == null) return;
        String today = WidgetStore.today();
        String uid = WidgetStore.uid(context);
        JSONObject links = sheet.getJSONObject("links");

        JSONArray cells = new JSONArray();
        JSONArray study = new JSONArray();
        List<String> sent = new ArrayList<>();
        JSONArray taps = WidgetStore.taps(context);
        for (int i = 0; i < taps.length(); i++) {
            JSONObject tap = taps.getJSONObject(i);
            if (!uid.equals(tap.optString("uid")) || tap.optBoolean("sent")) continue;
            boolean done = tap.optBoolean("done");
            String kind = tap.optString("kind");
            if (kind.equals("task")) {
                if (!WidgetStore.isSheetTask(context, tap.optString("taskId"))) continue;
                study.put(new JSONObject().put("id", tap.optString("taskId")).put("done", done));
            } else {
                String row = rowOf(links, kind.equals("gym") ? "habit_gym" : tap.optString("habitId"));
                if (row == null) continue;
                cells.put(new JSONObject().put("date", tap.optString("date")).put("habit", row).put("value", done ? "✓" : tap.optBoolean("missed") ? "✗" : ""));
            }
            sent.add(tap.optString("id"));
        }

        JSONObject ask = new JSONObject()
            .put("key", sheet.getString("key"))
            .put("months", new JSONArray().put(today.substring(0, 7)))
            .put("set", cells)
            .put("study", new JSONObject().put("done", study));
        JSONObject answer = new JSONObject(post(sheet.getString("url"), ask.toString()));
        if (!answer.optBoolean("ok")) throw new JSONException("refused");
        WidgetStore.saveSheetAnswer(context, answer, sent);
        LnWidget.refreshAll(context);
    }

    private static String rowOf(JSONObject links, String habitId) {
        JSONArray names = links.names();
        for (int i = 0; names != null && i < names.length(); i++) {
            if (links.optString(names.optString(i)).equals(habitId)) return names.optString(i);
        }
        return null;
    }

    /** Apps Script answers a POST with a redirect to where the result can be read. */
    private static String post(String address, String body) throws IOException {
        HttpURLConnection connection = open(address);
        try {
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestProperty("Content-Type", "text/plain;charset=utf-8");
            connection.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
            int status = connection.getResponseCode();
            if (status == HttpURLConnection.HTTP_OK) return read(connection);
            String next = connection.getHeaderField("Location");
            if (status / 100 != 3 || next == null) throw new IOException("status " + status);
            HttpURLConnection result = open(new URL(new URL(address), next).toString());
            try {
                if (result.getResponseCode() != HttpURLConnection.HTTP_OK) throw new IOException("status " + result.getResponseCode());
                return read(result);
            } finally {
                result.disconnect();
            }
        } finally {
            connection.disconnect();
        }
    }

    private static HttpURLConnection open(String address) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setConnectTimeout(20_000);
        connection.setReadTimeout(45_000);
        return connection;
    }

    private static String read(HttpURLConnection connection) throws IOException {
        try (InputStream in = connection.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
