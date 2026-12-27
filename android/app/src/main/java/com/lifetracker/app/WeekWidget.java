package com.lifetracker.app;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Monday to Sunday as bars: how many of each day's habits were done. */
public class WeekWidget extends LnWidget {

    // In dp, matching res/layout/widget_week.xml
    private static final int AROUND = 2 * 14 + 34;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject log = data == null ? null : data.optJSONObject("log");
        if (log == null || log.optJSONObject(today) == null) return signedOut(context);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_week);
        views.setOnClickPendingIntent(android.R.id.background, openApp(context));

        float[] shares = new float[7];
        float sum = 0;
        int counted = 0;
        int now = -1;
        String day = WidgetArt.mondayOf(today);
        for (int i = 0; i < 7; i++, day = WidgetArt.addDays(day, 1)) {
            if (day.equals(today)) now = i;
            float share = day.compareTo(today) > 0 ? -1 : HabitsWidget.share(log, day);
            shares[i] = Math.max(0, share);
            if (share < 0) continue;
            sum += share;
            counted++;
        }
        int percent = counted == 0 ? 0 : Math.round(sum / counted * 100);
        views.setTextViewText(R.id.week_percent, context.getString(R.string.widget_percent, percent));
        views.setImageViewBitmap(R.id.week_bars, WidgetArt.bars(context, shares, now, width - 2 * 14, Math.max(40, height - AROUND)));
        return views;
    }
}
