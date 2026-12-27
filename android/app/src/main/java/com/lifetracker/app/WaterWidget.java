package com.lifetracker.app;

import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Today's water as a filling drop of colour, with one large button. */
public class WaterWidget extends LnWidget {

    // In dp, matching res/layout/widget_water.xml
    private static final int AROUND = 2 * 14 + 44 + 8;

    private static final int SIDE_FROM = 230;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject day = data == null ? null : data.optJSONObject("days").optJSONObject(today);
        if (day == null) return signedOut(context);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_water);
        views.setOnClickPendingIntent(android.R.id.background, openApp(context));

        int glasses = day.optInt("water");
        int goal = Math.max(1, data.optInt("waterGoal", 8));
        int size = Math.max(48, Math.min(height - AROUND, width - 2 * 14));
        views.setImageViewBitmap(R.id.water_level, WidgetArt.level(context, size, (float) glasses / goal));
        views.setTextViewText(R.id.water_count, String.valueOf(glasses));
        views.setTextViewText(R.id.water_goal, context.getString(R.string.widget_of, goal));
        views.setViewVisibility(R.id.water_goal, size >= 76 ? View.VISIBLE : View.GONE);
        views.setContentDescription(R.id.water_circle, context.getString(R.string.widget_glasses_spoken, glasses, goal));

        views.setViewVisibility(R.id.water_side, width >= SIDE_FROM ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.water_left, glasses >= goal
            ? context.getString(R.string.widget_water_reached)
            : context.getResources().getQuantityString(R.plurals.widget_water_left, goal - glasses, goal - glasses));
        views.setOnClickPendingIntent(R.id.water_add, tap(context, today, "water", null, true));
        return views;
    }
}
