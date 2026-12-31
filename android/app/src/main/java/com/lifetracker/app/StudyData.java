package com.lifetracker.app;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The study part of the snapshot (studySnapshot in src/lib/study.js), and what the
 * buttons of FocusWidget do to it. pressTimer in the same file does the same to the
 * app's own timer when it next opens, so the two must agree.
 */
final class StudyData {

    private static final long MINUTE = 60_000L;
    /** For this long the widgets say that the time is up. */
    private static final long OVER_FOR = 60 * MINUTE;

    static final class Subject {

        final String name;
        final int minutes;

        Subject(String name, int minutes) {
            this.name = name;
            this.minutes = minutes;
        }
    }

    private StudyData() {}

    static void press(JSONObject study, JSONObject tap) throws JSONException {
        if (study == null) return;
        long at = tap.optLong("at");
        settle(study, at);
        study.remove("over");
        JSONObject timer = study.optJSONObject("timer");
        String what = tap.optString("do");
        if (what.equals("resume")) {
            if (timer != null && timer.optLong("ends") == 0) timer.put("ends", at + timer.optLong("left")).put("tapped", true);
            return;
        }
        if (timer != null) {
            count(study, timer, at);
            study.remove("timer");
        }
        if (what.equals("stop")) return;
        boolean focus = what.equals("focus");
        long length = tap.optInt("minutes") * MINUTE;
        study.put("timer", new JSONObject()
            .put("focus", focus)
            .put("name", focus ? tap.optString("name") : "")
            .put("minutes", tap.optInt("minutes"))
            .put("day", tap.optString("date"))
            .put("left", length)
            .put("ends", at + length)
            .put("tapped", true)); // the app doesn't know it yet, so its end is told by StudyNotice
    }

    /** Counts a timer that has run out by then, and leaves "over" in its place. */
    static void settle(JSONObject study, long at) throws JSONException {
        JSONObject timer = study == null ? null : study.optJSONObject("timer");
        long ends = timer == null ? 0 : timer.optLong("ends");
        if (ends == 0 || ends > at) return;
        count(study, timer, at);
        study.remove("timer");
        study.put("over", timer);
    }

    private static void count(JSONObject study, JSONObject timer, long at) throws JSONException {
        if (!timer.optBoolean("focus")) return;
        long ends = timer.optLong("ends");
        long left = ends == 0 ? timer.optLong("left") : Math.max(0, ends - at);
        int minutes = (int) ((timer.optInt("minutes") * MINUTE - left) / MINUTE);
        if (minutes <= 0) return;
        String day = timer.optString("day");
        String name = timer.optString("name");
        JSONObject days = study.optJSONObject("days");
        if (days == null) study.put("days", days = new JSONObject());
        days.put(day, days.optInt(day) + minutes);
        if (day.compareTo(study.optString("today")) > 0) study.put("today", day).put("todaySubjects", new JSONArray());
        if (day.equals(study.optString("today"))) add(study, "todaySubjects", name, minutes);
        String monday = WidgetArt.mondayOf(day);
        if (monday.compareTo(study.optString("monday")) > 0) study.put("monday", monday).put("subjects", new JSONArray());
        if (monday.equals(study.optString("monday"))) add(study, "subjects", name, minutes);
    }

    private static void add(JSONObject study, String list, String name, int minutes) throws JSONException {
        JSONArray all = study.optJSONArray(list);
        if (all == null) study.put(list, all = new JSONArray());
        for (int i = 0; i < all.length(); i++) {
            JSONObject one = all.getJSONObject(i);
            if (!one.optString("name").equals(name)) continue;
            one.put("minutes", one.optInt("minutes") + minutes);
            return;
        }
        all.put(new JSONObject().put("name", name).put("minutes", minutes));
    }

    /** The timer that ran out a moment ago; null if none did. */
    static JSONObject over(JSONObject study) {
        JSONObject over = study.optJSONObject("over");
        return over != null && System.currentTimeMillis() - over.optLong("ends") < OVER_FOR ? over : null;
    }

    static int minutes(JSONObject study, String day) {
        JSONObject days = study.optJSONObject("days");
        return days == null ? 0 : days.optInt(day);
    }

    static int minutesLeft(JSONObject timer) {
        return (int) ((timer.optLong("left") + MINUTE - 1) / MINUTE);
    }

    static int goal(JSONObject study) {
        return Math.max(1, study.optInt("goal", 1));
    }

    /** { minutes, days on which the goal was reached } in the month of that day. */
    static int[] month(JSONObject study, String today) {
        int[] sum = new int[2];
        JSONObject days = study.optJSONObject("days");
        for (Iterator<String> keys = days == null ? null : days.keys(); keys != null && keys.hasNext(); ) {
            String day = keys.next();
            if (!day.startsWith(today.substring(0, 7))) continue;
            sum[0] += days.optInt(day);
            if (days.optInt(day) >= goal(study)) sum[1]++;
        }
        return sum;
    }

    /** This week's, most first; none when the app was last open in another week. */
    static List<Subject> weekSubjects(JSONObject study, String today) {
        return subjects(study.optString("monday").equals(WidgetArt.mondayOf(today)) ? study.optJSONArray("subjects") : null);
    }

    static List<Subject> todaySubjects(JSONObject study, String today) {
        return subjects(study.optString("today").equals(today) ? study.optJSONArray("todaySubjects") : null);
    }

    private static List<Subject> subjects(JSONArray saved) {
        List<Subject> subjects = new ArrayList<>();
        for (int i = 0; saved != null && i < saved.length(); i++) {
            JSONObject one = saved.optJSONObject(i);
            if (one != null) subjects.add(new Subject(one.optString("name"), one.optInt("minutes")));
        }
        subjects.sort((a, b) -> b.minutes - a.minutes);
        return subjects;
    }
}
