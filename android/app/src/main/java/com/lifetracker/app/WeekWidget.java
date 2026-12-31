package com.lifetracker.app;

import android.content.Context;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Monday to Sunday as bars: how many of each day's habits were done. Large: also how often each one was. */
public class WeekWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends WeekWidget {}

    public static class Large extends WeekWidget {}

    // In dp, matching res/layout/widget_week.xml
    private static final int AROUND = 2 * 14 + 34;
    private static final int ROW_HEIGHT = 34;

    private static final int LIST_FROM = 190;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject log = data == null ? null : data.optJSONObject("log");
        if (log == null || log.optJSONObject(today) == null) return signedOut(context);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_week);
        views.setOnClickPendingIntent(android.R.id.background, openApp(context));

        HabitsWidget.Week week = HabitsWidget.week(log, today);
        views.setTextViewText(R.id.week_percent, context.getString(R.string.widget_percent, week.percent));

        views.setTextViewTextSize(R.id.week_title, TypedValue.COMPLEX_UNIT_SP, width < 150 ? 14 : 18);

        int room = Math.max(40, height - AROUND);
        boolean list = room >= LIST_FROM;
        int bars = list ? Math.max(100, room * 2 / 5) : room;
        views.setImageViewBitmap(R.id.week_bars, WidgetArt.bars(context, week.shares, week.now, width - 2 * 14, bars, WidgetArt.ON_LIGHT));
        views.setViewVisibility(R.id.habits_side, list ? View.VISIBLE : View.GONE);
        if (list) HabitsWidget.drawTotals(context, views, HabitsWidget.totals(data, log, WidgetArt.mondayOf(today), today), (room - bars - 10) / ROW_HEIGHT, true);
        return views;
    }
}
