package com.lifetracker.app;

import android.content.Context;
import android.graphics.Paint;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** The month, with a ring for each day that fills up to the study goal. Large: also how much and how often. */
public class StudyMonthWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends StudyMonthWidget {}

    public static class Large extends StudyMonthWidget {}

    // In dp, matching res/layout/widget_study_month.xml
    private static final int PADDING = 14;
    private static final int TITLE = 26;
    private static final int LINE = 24;

    private static final int TITLE_FROM = 160;
    private static final int LINE_FROM = 250;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject study = data == null ? null : data.optJSONObject("study");
        if (study == null) return signedOut(context);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_study_month);
        views.setOnClickPendingIntent(android.R.id.background, openPage(context, "/study"));

        int goal = StudyData.goal(study);
        int[] month = StudyData.month(study, today);
        String title = DateFormat.format(DateFormat.getBestDateTimePattern(context.getResources().getConfiguration().getLocales().get(0), "MMMMyyyy"), WidgetArt.calendar(today)).toString();
        String sum = context.getString(R.string.widget_month_sum, StudyWidget.text(context, month[0]), context.getResources().getQuantityString(R.plurals.widget_days, month[1], month[1]));
        boolean titled = height >= TITLE_FROM;
        boolean lined = height >= LINE_FROM;
        views.setViewVisibility(R.id.month_title, titled ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.month_title, title);
        views.setViewVisibility(R.id.month_sum, lined ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.month_sum, sum);
        views.setContentDescription(R.id.month_days, title + ". " + sum);
        views.setImageViewBitmap(R.id.month_days, WidgetArt.month(context, today, width - 2 * PADDING, height - 2 * PADDING - (titled ? TITLE : 0) - (lined ? LINE : 0), (canvas, paint, day, number, x, y, r) -> {
            boolean isToday = day.equals(today);
            float share = Math.min(1f, StudyData.minutes(study, day) / (float) goal);
            float size = r * 1.02f;
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setStrokeWidth(r * 0.2f);
            paint.setColor(context.getColor(R.color.widget_ring_on_black));
            canvas.drawCircle(x, y, size, paint);
            paint.setColor(context.getColor(R.color.widget_green));
            if (share > 0) canvas.drawArc(x - size, y - size, x + size, y + size, -90, 360 * share, false, paint);
            paint.setTextSize(r * 0.9f);
            paint.setFakeBoldText(isToday || share > 0);
            paint.setColor(context.getColor(isToday ? R.color.widget_green : day.compareTo(today) > 0 ? R.color.widget_off : R.color.widget_text));
            WidgetArt.text(canvas, paint, String.valueOf(number), x, y);
        }));
        return views;
    }
}
