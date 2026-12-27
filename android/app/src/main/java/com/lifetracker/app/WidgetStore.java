package com.lifetracker.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Collection;
import java.util.Date;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What the widget knows, kept on the phone so it works with the app closed:
 * the snapshot written by the app (see src/lib/widget.js), and the taps made
 * since, which the app collects when it next opens.
 */
final class WidgetStore {

    private static final String FILE = "today_widget";
    private static final String SNAPSHOT = "snapshot";
    private static final String TAPS = "taps";

    private WidgetStore() {}

    /** One day as the widget should show it. Waiting taps are in "done"; "wasDone" is without them. */
    static final class Day {

        final JSONArray habits;
        final int water;
        final int waterGoal;

        Day(JSONArray habits, int water, int waterGoal) {
            this.habits = habits;
            this.water = water;
            this.waterGoal = waterGoal;
        }
    }

    static String today() {
        // Locale.US: dates are keys here, and some locales use other digits
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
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
        prefs(context).edit().putString(SNAPSHOT, snapshot.toString()).putString(TAPS, waiting.toString()).commit();
    }

    /** Waiting taps stay: they carry their owner's id and are applied at the next sign-in. */
    static synchronized void clear(Context context) {
        prefs(context).edit().remove(SNAPSHOT).commit();
    }

    static void tapHabit(Context context, String date, String habitId, boolean done) {
        addTap(context, date, "habit", habitId, done);
    }

    static void tapWater(Context context, String date) {
        addTap(context, date, "water", null, false);
    }

    private static synchronized void addTap(Context context, String date, String kind, String habitId, boolean done) {
        String uid = snapshot(context).optString("uid");
        if (uid.isEmpty()) return;
        try {
            JSONObject tap = new JSONObject()
                .put("id", UUID.randomUUID().toString())
                .put("uid", uid)
                .put("date", date)
                .put("at", System.currentTimeMillis())
                .put("kind", kind);
            if (habitId != null) tap.put("habitId", habitId).put("done", done);
            // commit, not apply: the process may end as soon as the tap is handled
            prefs(context).edit().putString(TAPS, taps(context).put(tap).toString()).commit();
        } catch (JSONException e) {
            throw new IllegalStateException(e); // only for non-finite numbers
        }
    }

    private static void put(JSONObject object, String key, boolean value) {
        try {
            object.put(key, value);
        } catch (JSONException e) {
            throw new IllegalStateException(e); // only for a null key
        }
    }

    /** Null when signed out, or when the app hasn't been opened for a week. */
    static synchronized Day day(Context context, String date) {
        JSONObject snapshot = snapshot(context);
        JSONObject days = snapshot.optJSONObject("days");
        JSONObject day = days == null ? null : days.optJSONObject(date);
        JSONArray habits = day == null ? null : day.optJSONArray("habits");
        if (habits == null) return null;

        int water = day.optInt("water");
        for (int h = 0; h < habits.length(); h++) {
            JSONObject habit = habits.optJSONObject(h);
            if (habit != null) put(habit, "wasDone", habit.optBoolean("done"));
        }
        JSONArray taps = taps(context);
        for (int i = 0; i < taps.length(); i++) {
            JSONObject tap = taps.optJSONObject(i);
            if (tap == null || !date.equals(tap.optString("date")) || !tap.optString("uid").equals(snapshot.optString("uid"))) continue;
            if ("water".equals(tap.optString("kind"))) {
                water++;
                continue;
            }
            for (int h = 0; h < habits.length(); h++) {
                JSONObject habit = habits.optJSONObject(h);
                if (habit == null || !habit.optString("id").equals(tap.optString("habitId"))) continue;
                put(habit, "done", tap.optBoolean("done"));
            }
        }
        return new Day(habits, water, snapshot.optInt("waterGoal", 8));
    }
}
