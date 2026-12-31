package com.lifetracker.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Date;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What the widgets know, kept on the phone so they work with the app closed:
 * the snapshot written by the app (see src/lib/widget.js), and the taps made
 * since, which the app collects when it next opens.
 */
final class WidgetStore {

    private static final String FILE = "today_widget";
    private static final String SNAPSHOT = "snapshot";
    private static final String TAPS = "taps";
    /** The sheet's last answer to SheetSyncJob, if newer than the snapshot. */
    private static final String SHEET = "sheet";

    /** End of the last study timer that was told with a notification. */
    private static final String NOTICED = "noticed";
    private static final long DOUBLE_TAP_MS = 700;

    private WidgetStore() {}

    static String today() {
        return format("yyyy-MM-dd");
    }

    /** Now, written the way the app writes a task's due date. */
    static String now() {
        return format("yyyy-MM-dd'T'HH:mm");
    }

    private static String format(String pattern) {
        // Locale.US: these are keys, and some locales use other digits
        return new SimpleDateFormat(pattern, Locale.US).format(new Date());
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    private static JSONObject snapshot(Context context) {
        try {
            return new JSONObject(prefs(context).getString(SNAPSHOT, "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    static synchronized JSONArray taps(Context context) {
        try {
            return new JSONArray(prefs(context).getString(TAPS, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /** Saves what the app sent and drops the taps it has taken over, in one step. */
    static synchronized void update(Context context, JSONObject snapshot, Collection<String> applied) {
        JSONArray taps = taps(context);
        JSONArray waiting = new JSONArray();
        for (int i = 0; i < taps.length(); i++) {
            JSONObject tap = taps.optJSONObject(i);
            if (tap != null && !applied.contains(tap.optString("id"))) waiting.put(tap);
        }
        prefs(context).edit().putString(SNAPSHOT, snapshot.toString()).putString(TAPS, waiting.toString()).remove(SHEET).commit();
    }

    /** Waiting taps stay: they carry their owner's id and are applied at the next sign-in. */
    static synchronized void clear(Context context) {
        prefs(context).edit().remove(SNAPSHOT).remove(SHEET).commit();
    }

    static String uid(Context context) {
        return snapshot(context).optString("uid");
    }

    /** When the study timer runs out; 0 if none is running. */
    static long studyEnds(Context context) {
        JSONObject data = load(context);
        JSONObject study = data == null ? null : data.optJSONObject("study");
        JSONObject timer = study == null ? null : study.optJSONObject("timer");
        return timer == null ? 0 : timer.optLong("ends");
    }

    /** url, key and links of the connected sheet; null without one. */
    static JSONObject sheet(Context context) {
        return snapshot(context).optJSONObject("sheet");
    }

    /** Is this task a line of the sheet's study plan? */
    static boolean isSheetTask(Context context, String id) {
        JSONObject data = snapshot(context);
        JSONObject days = data.optJSONObject("days");
        for (Iterator<String> dates = days == null ? null : days.keys(); dates != null && dates.hasNext(); ) {
            JSONObject task = find(days.optJSONObject(dates.next()), "tasks", id);
            if (task != null) return task.optBoolean("sheet");
        }
        // Added to the sheet since the app was last open
        String answer = prefs(context).getString(SHEET, null);
        return answer != null && answer.contains(JSONObject.quote(id));
    }

    /** Taps the sheet now has stay queued for the app, marked so they aren't sent again. */
    static synchronized void saveSheetAnswer(Context context, JSONObject answer, Collection<String> sent) throws JSONException {
        JSONArray taps = taps(context);
        for (int i = 0; i < taps.length(); i++) {
            JSONObject tap = taps.optJSONObject(i);
            if (tap != null && sent.contains(tap.optString("id"))) tap.put("sent", true);
        }
        prefs(context).edit().putString(SHEET, answer.toString()).putString(TAPS, taps.toString()).commit();
    }

    /** @param kind habit, task, gym, water or mistake; @param id of the habit or task, else null */
    static synchronized void addTap(Context context, String date, String kind, String id, boolean done, boolean missed) {
        String uid = snapshot(context).optString("uid");
        if (uid.isEmpty()) return;
        try {
            JSONObject tap = new JSONObject()
                .put("id", UUID.randomUUID().toString())
                .put("uid", uid)
                .put("date", date)
                .put("at", System.currentTimeMillis())
                .put("kind", kind)
                .put("done", done)
                .put("missed", missed);
            if (id != null) tap.put(kind + "Id", id);
            // commit, not apply: the process may end as soon as the tap is handled
            prefs(context).edit().putString(TAPS, taps(context).put(tap).toString()).commit();
        } catch (JSONException e) {
            throw new IllegalStateException(e); // only for non-finite numbers
        }
    }

    /** @param what focus, break, resume or stop. False when nothing comes of it. */
    static synchronized boolean addStudyTap(Context context, String what) {
        JSONObject data = load(context);
        JSONObject study = data == null ? null : data.optJSONObject("study");
        if (study == null) return false;
        long now = System.currentTimeMillis();
        JSONArray taps = taps(context);
        JSONObject last = taps.optJSONObject(taps.length() - 1);
        // A double tap would press the button that takes its place
        if (last != null && last.optString("kind").equals("study") && Math.abs(now - last.optLong("at")) < DOUBLE_TAP_MS) return false;
        try {
            JSONObject tap = new JSONObject()
                .put("id", UUID.randomUUID().toString())
                .put("uid", data.optString("uid"))
                .put("date", today())
                .put("at", now)
                .put("kind", "study")
                .put("do", what)
                .put("minutes", Math.max(1, study.optInt(what.equals("break") ? "rest" : "focus", 25)));
            JSONObject next = study.optJSONObject("next");
            if (next != null && what.equals("focus")) tap.put("subject", next.opt("id")).put("name", next.optString("name"));
            prefs(context).edit().putString(TAPS, taps.put(tap).toString()).commit();
            return true;
        } catch (JSONException e) {
            throw new IllegalStateException(e); // only for non-finite numbers
        }
    }

    /** The app's own notification for the end of its timer; 0 for none. */
    static int studyNotice(Context context) {
        JSONObject study = snapshot(context).optJSONObject("study");
        JSONObject timer = study == null ? null : study.optJSONObject("timer");
        return timer == null ? 0 : timer.optInt("notice");
    }

    /** True once for each end of a timer. */
    static synchronized boolean firstNotice(Context context, long end) {
        if (prefs(context).getLong(NOTICED, 0) == end) return false;
        return prefs(context).edit().putLong(NOTICED, end).commit();
    }

    /**
     * The snapshot with waiting taps worked in. Habits and tasks they changed
     * have the time of the last tap in "tapped", and in "wasMarked" whether the
     * app itself has them as done or missed. Null when signed out.
     */
    static synchronized JSONObject load(Context context) {
        JSONObject data = snapshot(context);
        if (data.optJSONObject("days") == null) return null;
        JSONArray taps = taps(context);
        try {
            boolean fromSheet = applySheet(data, prefs(context).getString(SHEET, null));
            for (int i = 0; i < taps.length(); i++) {
                JSONObject tap = taps.optJSONObject(i);
                if (tap == null || !tap.optString("uid").equals(data.optString("uid"))) continue;
                if (fromSheet && tap.optBoolean("sent")) continue; // the sheet's answer has it already
                apply(data, tap);
            }
            StudyData.settle(data.optJSONObject("study"), System.currentTimeMillis());
        } catch (JSONException e) {
            throw new IllegalStateException(e); // only for null keys
        }
        return data;
    }

    /** Works the sheet's answer in. False if there is none, or the app has changes the sheet lacks. */
    private static boolean applySheet(JSONObject data, String saved) throws JSONException {
        JSONObject sheet = data.optJSONObject("sheet");
        if (saved == null || sheet == null || !sheet.optBoolean("current")) return false;
        JSONObject answer = new JSONObject(saved);
        JSONObject months = answer.getJSONObject("months");
        for (Iterator<String> names = months.keys(); names.hasNext(); ) {
            String month = names.next();
            JSONArray rows = months.getJSONObject(month).getJSONArray("habits");
            for (int r = 0; r < rows.length(); r++) {
                String habitId = sheet.getJSONObject("links").optString(rows.getJSONArray(r).getString(0));
                if (habitId.isEmpty()) continue;
                JSONArray values = rows.getJSONArray(r).getJSONArray(1);
                for (int i = 0; i < values.length(); i++) {
                    applyCell(data, month + String.format(Locale.US, "-%02d", i + 1), habitId, values.getString(i));
                }
            }
        }
        JSONArray study = answer.optJSONArray("study");
        if (study != null) applyStudy(data, study);
        return true;
    }

    private static void applyCell(JSONObject data, String date, String habitId, String value) throws JSONException {
        JSONObject logged = data.getJSONObject("log").optJSONObject(date);
        if (logged == null) return;
        boolean done = value.equals("✓");
        JSONObject day = data.getJSONObject("days").optJSONObject(date);
        if (habitId.equals("habit_gym")) {
            JSONObject gym = data.getJSONObject("gym");
            if (gym.optString(date).equals("workout")) return; // from the workout log
            String status = done ? "done" : value.equals("✗") ? "skipped" : value.equals("-") ? "rest" : null;
            if (status == null) gym.remove(date);
            else gym.put(date, status);
        }
        JSONObject habit = find(day, "habits", habitId);
        if (habit != null) {
            habit.put("done", done).put("missed", value.equals("✗"));
            if (value.equals("-")) habit.put("due", false);
        }
        if (done) logged.put(habitId, 1);
        else if (value.equals("-")) logged.remove(habitId);
        else if (value.equals("✗") || logged.has(habitId)) logged.put(habitId, 0);
    }

    /** The study plan's lines take the place of the ones in the snapshot. */
    private static void applyStudy(JSONObject data, JSONArray rows) throws JSONException {
        JSONObject days = data.getJSONObject("days");
        for (Iterator<String> dates = days.keys(); dates.hasNext(); ) {
            String date = dates.next();
            JSONObject day = days.getJSONObject(date);
            List<JSONObject> tasks = notFromSheet(day.getJSONArray("tasks"));
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.getJSONObject(i);
                boolean done = row.optBoolean("done");
                String due = row.optString("date");
                if (due.isEmpty() || (done ? !due.equals(date) : due.compareTo(date) > 0)) continue;
                tasks.add(task(row));
            }
            day.put("tasks", byDue(tasks));
        }
        List<JSONObject> upcoming = notFromSheet(data.getJSONArray("upcoming"));
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.getJSONObject(i);
            if (!row.optBoolean("done") && row.optString("date").compareTo(today()) >= 0) upcoming.add(task(row));
        }
        data.put("upcoming", byDue(upcoming));
    }

    private static List<JSONObject> notFromSheet(JSONArray tasks) {
        List<JSONObject> others = new ArrayList<>();
        for (int i = 0; i < tasks.length(); i++) {
            JSONObject task = tasks.optJSONObject(i);
            if (task != null && !task.optBoolean("sheet")) others.add(task);
        }
        return others;
    }

    private static JSONObject task(JSONObject row) throws JSONException {
        String time = row.optString("time");
        return new JSONObject().put("id", row.getString("id")).put("title", row.getString("task")).put("sheet", true)
            .put("due", row.getString("date") + "T" + (time.isEmpty() ? "23:59" : time)).put("done", row.optBoolean("done"));
    }

    private static JSONArray byDue(List<JSONObject> tasks) {
        tasks.sort((a, b) -> a.optString("due").compareTo(b.optString("due")));
        return new JSONArray(tasks);
    }

    private static void apply(JSONObject data, JSONObject tap) throws JSONException {
        String date = tap.optString("date");
        String kind = tap.optString("kind");
        boolean done = tap.optBoolean("done");
        boolean missed = tap.optBoolean("missed");
        long at = tap.optLong("at");
        JSONObject day = data.getJSONObject("days").optJSONObject(date);

        switch (kind) {
            case "water":
                if (day != null) day.put("water", day.optInt("water") + 1);
                break;
            case "study":
                StudyData.press(data.optJSONObject("study"), tap);
                break;
            case "mistake":
                addMistake(data.optJSONObject("mistakes"), date, done ? 1 : -1);
                break;
            case "task":
                for (Iterator<String> dates = data.getJSONObject("days").keys(); dates.hasNext(); ) {
                    String other = dates.next();
                    JSONObject task = find(data.getJSONObject("days").optJSONObject(other), "tasks", tap.optString("taskId"));
                    if (task == null || other.compareTo(date) < 0) continue;
                    mark(task, done, false, at);
                    // Finished on an earlier day: no longer on this day's list
                    task.put("hidden", done && !other.equals(date));
                }
                JSONObject next = find(data, "upcoming", tap.optString("taskId"));
                if (next != null) mark(next, done, false, at);
                break;
            case "gym":
                JSONObject gym = data.optJSONObject("gym");
                if (gym != null) {
                    if (!done && gym.optString(date).equals("workout")) break; // from the workout log
                    if (done || missed) gym.put(date, done ? "done" : "skipped");
                    else gym.remove(date);
                }
                setHabit(data, day, date, "habit_gym", done, missed, at);
                break;
            case "habit":
                setHabit(data, day, date, tap.optString("habitId"), done, missed, at);
                break;
            default:
        }
    }

    private static void addMistake(JSONObject mistakes, String date, int change) throws JSONException {
        if (mistakes == null) return;
        // Made after the app was last open on another day: none of that day's were known
        int undo = mistakes.optString("today").equals(date) ? mistakes.optInt("undo") : 0;
        if (undo + change < 0) return;
        mistakes.put("today", date).put("undo", undo + change);
        for (String[] place : new String[][] { { "days", date }, { "months", date.substring(0, 7) } }) {
            JSONObject counts = mistakes.getJSONObject(place[0]);
            counts.put(place[1], Math.max(0, counts.optInt(place[1]) + change));
        }
    }

    private static void setHabit(JSONObject data, JSONObject day, String date, String id, boolean done, boolean missed, long at) throws JSONException {
        JSONObject habit = find(day, "habits", id);
        if (habit != null) mark(habit, done, missed, at);
        JSONObject log = data.optJSONObject("log");
        JSONObject logged = log == null ? null : log.optJSONObject(date);
        if (logged == null || find(data, "habits", id) == null) return;
        if (done || habit == null || habit.optBoolean("due", true)) logged.put(id, done ? 1 : 0);
        else logged.remove(id); // not planned for this day after all
    }

    private static void mark(JSONObject item, boolean done, boolean missed, long at) throws JSONException {
        if (!item.has("wasMarked")) item.put("wasMarked", item.optBoolean("done") || item.optBoolean("missed"));
        item.put("done", done).put("missed", missed).put("tapped", at);
    }

    /** Marked as not done, which is more than not being done yet. */
    static boolean isMissed(JSONObject data, String date, String habitId) {
        JSONObject habit = find(data.optJSONObject("days").optJSONObject(date), "habits", habitId);
        return habit != null && habit.optBoolean("missed");
    }

    private static JSONObject find(JSONObject parent, String list, String id) {
        JSONArray items = parent == null ? null : parent.optJSONArray(list);
        for (int i = 0; items != null && i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item != null && item.optString("id").equals(id)) return item;
        }
        return null;
    }
}
