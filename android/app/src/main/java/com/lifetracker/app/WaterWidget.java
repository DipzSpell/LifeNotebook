package com.lifetracker.app;

import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Today's water as a filling drop of colour, with one large button. Large: also this week. */
public class WaterWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends WaterWidget {}

    public static class Large extends WaterWidget {}

    // In dp, matching res/layout/widget_water.xml
    private static final int AROUND = 2 * 14 + 44 + 8;

    private static final int WEEK_LABEL = 34;

    private static final int SIDE_WIDTH = 16 + 104;
    private static final int WEEK_FROM = 290;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject day = data == null ? null : data.optJSONObject("days").optJSONObject(today);
        if (day == null) return signedOut(context);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_water);
        views.setOnClickPendingIntent(android.R.id.background, openApp(context));

        int glasses = day.optInt("water");
        int goal = Math.max(1, data.optInt("waterGoal", 8));
        boolean week = height >= WEEK_FROM;
        int bars = (height - AROUND) * 2 / 5;
        views.setViewVisibility(R.id.water_week, week ? View.VISIBLE : View.GONE);
        if (week) drawWeek(context, views, data, today, goal, width - 2 * 14, bars);
        int size = Math.max(48, Math.min(height - AROUND - (week ? bars + WEEK_LABEL : 0), width - 2 * 14));
        views.setImageViewBitmap(R.id.water_level, WidgetArt.level(context, size, (float) glasses / goal));
        views.setTextViewText(R.id.water_count, String.valueOf(glasses));
        views.setTextViewText(R.id.water_goal, context.getString(R.string.widget_of, goal));
        views.setViewVisibility(R.id.water_goal, size >= 76 ? View.VISIBLE : View.GONE);
        views.setContentDescription(R.id.water_circle, context.getString(R.string.widget_glasses_spoken, glasses, goal));

        views.setViewVisibility(R.id.water_side, width - 2 * 14 - size >= SIDE_WIDTH ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.water_left, glasses >= goal
            ? context.getString(R.string.widget_water_reached)
            : context.getResources().getQuantityString(R.plurals.widget_water_left, goal - glasses, goal - glasses));
        views.setOnClickPendingIntent(R.id.water_add, tap(context, today, "water", null, true));
        return views;
    }

    /** The days since the app was last open are in "days", as taps on the widget count there. */
    private static void drawWeek(Context context, RemoteViews views, JSONObject data, String today, int goal, int width, int height) {
        JSONObject before = data.optJSONObject("waterWeek"); // missing when saved by an older version of the app
        float[] shares = new float[7];
        int now = 0;
        int reached = 0;
        String day = WidgetArt.mondayOf(today);
        for (int i = 0; i < 7; i++, day = WidgetArt.addDays(day, 1)) {
            if (day.compareTo(today) > 0) break;
            now = i;
            JSONObject saved = data.optJSONObject("days").optJSONObject(day);
            int glasses = saved != null ? saved.optInt("water") : before == null ? 0 : before.optInt(day);
            shares[i] = Math.min(1, (float) glasses / goal);
            if (glasses >= goal) reached++;
        }
        views.setTextViewText(R.id.water_week_label, context.getResources().getQuantityString(R.plurals.widget_water_week, reached, reached));
        views.setImageViewBitmap(R.id.water_week_bars, WidgetArt.bars(context, shares, now, width, height, WidgetArt.ON_WATER));
    }
}
