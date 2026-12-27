package com.lifetracker.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Paint;
import android.os.Build;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** The month in habits: how full each day was, and how often each habit was done. */
public class HabitsWidget extends LnWidget {

    // Heights in dp, matching res/layout/widget_habits.xml and widget_habit_total.xml
    private static final int PADDING = 14;
    private static final int HEADER = 88;
    private static final int ROW_HEIGHT = 34;

    private static final int LIST_FROM = 300;

    private static final class Total {

        final String name;
        int done;
        int planned;

        Total(String name) {
            this.name = name;
        }
    }

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject log = data == null ? null : data.optJSONObject("log");
        if (log == null || log.optJSONObject(today) == null) return signedOut(context);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_habits);
        views.setOnClickPendingIntent(android.R.id.background, openApp(context));

        double sum = 0;
        int counted = 0;
        for (String day = today.substring(0, 8) + "01"; day.compareTo(today) <= 0; day = WidgetArt.addDays(day, 1)) {
            float share = share(log, day);
            if (share < 0) continue;
            sum += share;
            counted++;
        }
        int[] now = tally(log.optJSONObject(today));
        views.setTextViewText(R.id.habits_label, context.getString(R.string.widget_habits_in, DateFormat.format("LLL", WidgetArt.calendar(today))));
        views.setTextViewText(R.id.habits_percent, context.getString(R.string.widget_percent, counted == 0 ? 0 : Math.round(sum / counted * 100)));
        views.setTextViewText(R.id.habits_note, context.getString(R.string.widget_habits_note, now[0], now[1]));

        boolean list = width >= LIST_FROM;
        int inside = width - 2 * PADDING;
        views.setImageViewBitmap(R.id.habits_month, month(context, log, today, list ? inside * 11 / 20 : inside, height - 2 * PADDING - HEADER));
        views.setViewVisibility(R.id.habits_side, list ? View.VISIBLE : View.GONE);
        if (list) drawTotals(context, views, totals(data, log, today), (height - 2 * PADDING) / ROW_HEIGHT);
        return views;
    }

    /** Done and planned on one day. */
    private static int[] tally(JSONObject day) {
        int done = 0;
        JSONArray ids = day == null ? null : day.names();
        for (int i = 0; ids != null && i < ids.length(); i++) done += day.optInt(ids.optString(i));
        return new int[] { done, ids == null ? 0 : ids.length() };
    }

    /** 0 to 1; negative when nothing was planned. */
    private static float share(JSONObject log, String day) {
        int[] tally = tally(log.optJSONObject(day));
        return tally[1] == 0 ? -1 : (float) tally[0] / tally[1];
    }

    private static Bitmap month(Context context, JSONObject log, String today, int width, int height) {
        return WidgetArt.month(context, today, width, height, (canvas, paint, day, number, x, y, r) -> {
            boolean future = day.compareTo(today) > 0;
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setStrokeWidth(r * 0.16f);
            paint.setColor(context.getColor(R.color.widget_track));
            canvas.drawCircle(x, y, r, paint);
            float share = future ? 0 : share(log, day);
            if (share > 0) {
                paint.setColor(context.getColor(R.color.widget_green));
                canvas.drawArc(x - r, y - r, x + r, y + r, -90, 360 * share, false, paint);
            }
            boolean isToday = day.equals(today);
            paint.setTextSize(r * 0.95f);
            paint.setFakeBoldText(isToday);
            paint.setColor(context.getColor(isToday ? R.color.widget_orange : future ? R.color.widget_text_soft : R.color.widget_text));
            WidgetArt.text(canvas, paint, String.valueOf(number), x, y);
        });
    }

    private static List<Total> totals(JSONObject data, JSONObject log, String today) {
        List<Total> totals = new ArrayList<>();
        JSONArray habits = data.optJSONArray("habits");
        for (int i = 0; habits != null && i < habits.length(); i++) {
            JSONObject habit = habits.optJSONObject(i);
            if (habit == null) continue;
            Total total = new Total(habit.optString("name"));
            for (String day = today.substring(0, 8) + "01"; day.compareTo(today) <= 0; day = WidgetArt.addDays(day, 1)) {
                JSONObject logged = log.optJSONObject(day);
                if (logged == null || !logged.has(habit.optString("id"))) continue;
                total.planned++;
                total.done += logged.optInt(habit.optString("id"));
            }
            if (total.planned > 0) totals.add(total);
        }
        totals.sort((a, b) -> b.done - a.done);
        return totals;
    }

    /** A list that scrolls on Android 12 and later; before that, the rows that fit. */
    private static void drawTotals(Context context, RemoteViews views, List<Total> totals, int rows) {
        boolean scrolls = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S;
        views.setViewVisibility(R.id.habits_list, scrolls ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.habits_rows, scrolls ? View.GONE : View.VISIBLE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            RemoteViews.RemoteCollectionItems.Builder items = new RemoteViews.RemoteCollectionItems.Builder();
            for (int i = 0; i < totals.size(); i++) items.addItem(i, row(context, totals.get(i)));
            views.setRemoteAdapter(R.id.habits_list, items.build());
        } else {
            views.removeAllViews(R.id.habits_rows);
            for (int i = 0; i < Math.min(rows, totals.size()); i++) views.addView(R.id.habits_rows, row(context, totals.get(i)));
        }
    }

    private static RemoteViews row(Context context, Total total) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_habit_total);
        row.setTextViewText(R.id.total_name, total.name);
        row.setTextViewText(R.id.total_count, context.getString(R.string.widget_total, total.done, total.planned));
        return row;
    }
}
