package com.lifetracker.app;

import android.content.Context;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Today's tasks, gym, habits and water, each one tap. Small: no water. Large: the next task and how far each kind is. Two columns when wide. */
public class TodayWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends TodayWidget {}

    public static class Large extends TodayWidget {}

    // Heights in dp, matching res/layout/widget_today.xml and widget_item.xml
    private static final int SMALL_FRAME = 116;
    private static final int WATER = 52;
    private static final int LARGE_FRAME = 204;
    private static final int ROW_HEIGHT = 44;
    private static final int MAX_ROWS = 12;

    static final int TWO_COLUMNS_FROM = 420;

    /** Long enough to tap a habit again: done, missed, nothing. */
    static final long TURN_AFTER_MS = 3_000;

    /** A row: a task, the gym or a habit. */
    static final class Item {

        final String kind;
        final String id;
        final String name;
        final String note;
        final boolean done;
        final boolean missed;
        final boolean wasMarked;
        final long tapped;
        final boolean counts;

        Item(String kind, JSONObject from, String name, String note) {
            this.kind = kind;
            this.id = from.optString("id");
            this.name = name;
            this.note = note;
            this.done = from.optBoolean("done");
            this.missed = from.optBoolean("missed");
            this.wasMarked = from.optBoolean("wasMarked", done || missed);
            this.tapped = from.optLong("tapped");
            this.counts = done || from.optBoolean("due", true);
        }
    }

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject day = data == null ? null : data.optJSONObject("days").optJSONObject(today);
        if (day == null) return signedOut(context); // or the app hasn't been opened for a week

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today);
        views.setOnClickPendingIntent(android.R.id.background, openApp(context));

        boolean large = width >= 280 && height >= LARGE_FRAME + 2 * ROW_HEIGHT;
        boolean wide = width >= TWO_COLUMNS_FROM;
        boolean small = width < SMALL && height < SMALL;
        List<Item> items = items(context, day, today);

        views.setViewVisibility(R.id.widget_small_header, large ? View.GONE : View.VISIBLE);
        views.setViewVisibility(R.id.widget_large_header, large ? View.VISIBLE : View.GONE);
        if (large) {
            drawNext(context, views, data, today);
            drawBar(context, views, items, "task", R.id.bar_tasks, R.id.bar_tasks_label, R.id.bar_tasks_line, R.string.widget_tasks);
            drawBar(context, views, items, "gym", R.id.bar_gym, R.id.bar_gym_label, R.id.bar_gym_line, R.string.widget_gym);
            drawBar(context, views, items, "habit", R.id.bar_habits, R.id.bar_habits_label, R.id.bar_habits_line, R.string.widget_habits);
        } else {
            views.setTextViewText(R.id.widget_count, count(context, items, null));
        }

        int rows = Math.max(1, Math.min(MAX_ROWS, (height - (large ? LARGE_FRAME : small ? SMALL_FRAME - WATER : SMALL_FRAME)) / ROW_HEIGHT));
        drawItems(context, views, items, today, rows, width, false);
        views.setViewVisibility(R.id.widget_message, items.isEmpty() ? View.VISIBLE : View.GONE);

        views.setViewVisibility(R.id.widget_bottom, small ? View.GONE : View.VISIBLE);
        int glasses = day.optInt("water");
        int goal = data.optInt("waterGoal", 8);
        views.setTextViewText(R.id.widget_glasses, context.getString(R.string.widget_glasses, glasses, goal));
        views.setContentDescription(R.id.widget_glasses, context.getString(R.string.widget_glasses_spoken, glasses, goal));
        views.setOnClickPendingIntent(R.id.widget_add_water, tap(context, today, "water", null, true));

        drawGymWeek(context, views, data, today, wide);
        return views;
    }

    static List<Item> items(Context context, JSONObject day, String today) {
        List<Item> tasks = new ArrayList<>();
        List<Item> gym = new ArrayList<>();
        List<Item> habits = new ArrayList<>();
        JSONArray list = day.optJSONArray("tasks");
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject task = list.optJSONObject(i);
            if (task == null || task.optBoolean("hidden")) continue;
            String due = task.optString("due");
            // A task from another day is late, or was finished today
            String note = due.startsWith(today) ? time(context, due) : task.optBoolean("done") ? "" : context.getString(R.string.widget_late);
            tasks.add(new Item("task", task, task.optString("title"), note));
        }
        list = day.optJSONArray("habits");
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject habit = list.optJSONObject(i);
            if (habit == null) continue;
            boolean isGym = habit.optBoolean("gym");
            (isGym ? gym : habits).add(new Item(isGym ? "gym" : "habit", habit, habit.optString("name"), habit.optString("icon")));
        }
        tasks.addAll(gym);
        tasks.addAll(habits);
        return tasks;
    }

    /** "6:30 PM", or nothing for a task that only has a day. */
    private static String time(Context context, String due) {
        if (due.length() < 16 || due.startsWith("23:59", 11)) return "";
        Calendar at = WidgetArt.calendar(due);
        at.set(Calendar.HOUR_OF_DAY, Integer.parseInt(due.substring(11, 13)));
        at.set(Calendar.MINUTE, Integer.parseInt(due.substring(14, 16)));
        return DateFormat.getTimeFormat(context).format(at.getTime());
    }

    static String date(String day, String skeleton) {
        String pattern = DateFormat.getBestDateTimePattern(java.util.Locale.getDefault(), skeleton);
        return DateFormat.format(pattern, WidgetArt.calendar(day)).toString();
    }

    /** The next task with its time in big letters; without one, just the date. */
    private static void drawNext(Context context, RemoteViews views, JSONObject data, String today) {
        String label = date(today, "EEEEdMMMM");
        String title = context.getString(R.string.widget_name);
        String now = WidgetStore.now();
        JSONArray upcoming = data.optJSONArray("upcoming");
        for (int i = 0; upcoming != null && i < upcoming.length(); i++) {
            JSONObject task = upcoming.optJSONObject(i);
            if (task == null || task.optBoolean("done") || task.optString("due").compareTo(now) < 0) continue;
            String due = task.optString("due");
            String day = due.substring(0, 10);
            String when = day.equals(today) ? context.getString(R.string.widget_name)
                : day.equals(WidgetArt.addDays(today, 1)) ? context.getString(R.string.widget_tomorrow)
                : date(day, "EEEdMMM");
            label = context.getString(R.string.widget_next, (when + " " + time(context, due)).trim());
            title = task.optString("title");
            break;
        }
        views.setTextViewText(R.id.widget_next_label, label);
        views.setTextViewText(R.id.widget_next_title, title);
    }

    /** Done and total for one kind of row, or for all of them. */
    private static int[] tally(List<Item> items, String kind) {
        int done = 0;
        int total = 0;
        for (Item item : items) {
            if (kind != null && !kind.equals(item.kind)) continue;
            if (item.done) done++;
            if (item.counts) total++;
        }
        return new int[] { done, total };
    }

    static String count(Context context, List<Item> items, String kind) {
        int[] tally = tally(items, kind);
        return tally[1] == 0 ? "" : context.getString(R.string.widget_count, tally[0], tally[1]);
    }

    private static void drawBar(Context context, RemoteViews views, List<Item> items, String kind, int bar, int label, int line, int name) {
        int[] tally = tally(items, kind);
        views.setViewVisibility(bar, tally[1] == 0 ? View.GONE : View.VISIBLE);
        if (tally[1] == 0) return;
        views.setTextViewText(label, context.getString(R.string.widget_bar, context.getString(name), tally[0], tally[1]));
        views.setProgressBar(line, tally[1], tally[0], false);
    }

    /**
     * The rows to show when not all fit, what's left to do first. That order
     * ignores taps, so a row never moves away under the finger. Once every row
     * on show is marked and none was tapped just now, the next ones follow.
     */
    private static List<Item> page(List<Item> items, int room) {
        if (items.size() <= room) return items;
        List<Item> sorted = new ArrayList<>(items);
        sorted.sort((a, b) -> Boolean.compare(a.wasMarked, b.wasMarked));
        long now = System.currentTimeMillis();
        for (int from = 0; from < sorted.size(); from += room) {
            // The last page is filled up with rows from the one before
            int start = Math.min(from, sorted.size() - room);
            List<Item> page = sorted.subList(start, start + room);
            for (Item item : page) {
                if (!item.done && !item.missed || Math.abs(now - item.tapped) < TURN_AFTER_MS) return page;
            }
        }
        return sorted.subList(0, room);
    }

    /** @param onPaper dark text, for a light background */
    static void drawItems(Context context, RemoteViews views, List<Item> items, String today, int rows, int width, boolean onPaper) {
        boolean wide = width >= TWO_COLUMNS_FROM;
        List<Item> shown = page(items, wide ? rows * 2 : rows);

        views.removeAllViews(R.id.widget_column_1);
        views.removeAllViews(R.id.widget_column_2);
        views.setViewVisibility(R.id.widget_column_2, wide ? View.VISIBLE : View.GONE);
        for (int i = 0; i < shown.size(); i++) {
            Item item = shown.get(i);
            RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_item);
            row.setTextViewText(R.id.item_name, item.name);
            row.setTextViewText(R.id.item_note, item.note);
            row.setViewVisibility(R.id.item_note, width < SMALL ? View.GONE : View.VISIBLE); // the name needs the room
            row.setImageViewResource(R.id.item_check, item.done ? R.drawable.widget_check_on : item.missed ? R.drawable.widget_check_missed : R.drawable.widget_check_off);
            int color = item.kind.equals("task") ? R.color.widget_orange : item.kind.equals("gym") ? R.color.widget_green : R.color.widget_pink;
            row.setInt(R.id.item_check, "setColorFilter", context.getColor(onPaper ? R.color.widget_paper_accent : item.missed ? R.color.widget_missed : color));
            if (onPaper) {
                row.setTextColor(R.id.item_name, context.getColor(R.color.widget_ink));
                row.setTextColor(R.id.item_note, context.getColor(R.color.widget_ink_soft));
            }
            // Habits and the gym go round: done, missed, nothing. A task is done or not.
            boolean canMiss = !item.kind.equals("task");
            int spoken = item.missed ? R.string.widget_item_missed : !item.done ? R.string.widget_item_open
                : canMiss ? R.string.widget_item_done_can_miss : R.string.widget_item_done;
            row.setContentDescription(R.id.item_row, context.getString(spoken, item.name));
            row.setOnClickPendingIntent(R.id.item_row, tap(context, today, item.kind, item.kind.equals("gym") ? null : item.id,
                !item.done && !item.missed, item.done && canMiss));
            views.addView(wide && i % 2 == 1 ? R.id.widget_column_2 : R.id.widget_column_1, row);
        }
    }

    private static void drawGymWeek(Context context, RemoteViews views, JSONObject data, String today, boolean wide) {
        int target = data.optInt("gymTarget");
        views.setViewVisibility(R.id.widget_gym_week, wide && target > 0 ? View.VISIBLE : View.GONE);
        if (!wide || target == 0) return;
        JSONObject gym = data.optJSONObject("gym");
        views.setTextViewText(R.id.widget_gym_count, context.getString(R.string.widget_gym_week, WidgetArt.gymDays(gym, today), target));
        views.setImageViewBitmap(R.id.widget_gym_dots, WidgetArt.gymWeek(context, gym, today));
    }
}
