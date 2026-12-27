package com.lifetracker.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Paint;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Gym days this month, with a button for today. */
public class GymWidget extends LnWidget {

    // In dp, matching res/layout/widget_gym.xml
    private static final int PADDING = 14;

    private static final int CALENDAR_FROM = 260;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject log = data == null ? null : data.optJSONObject("log");
        JSONObject gym = data == null ? null : data.optJSONObject("gym");
        if (gym == null || log == null || log.optJSONObject(today) == null) return signedOut(context);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_gym);
        views.setOnClickPendingIntent(android.R.id.background, openApp(context));

        int days = 0;
        for (String day = today.substring(0, 8) + "01"; day.compareTo(today) <= 0; day = WidgetArt.addDays(day, 1)) {
            if (WidgetArt.isGymDay(gym, day)) days++;
        }
        views.setTextViewText(R.id.gym_label, context.getString(R.string.widget_gym_in, DateFormat.format("LLL", WidgetArt.calendar(today))));
        views.setTextViewText(R.id.gym_days, context.getResources().getQuantityString(R.plurals.widget_days, days, days));

        // Both buttons stay in place, so a double tap can't undo itself
        boolean done = WidgetArt.isGymDay(gym, today);
        boolean undo = "done".equals(gym.optString(today));
        views.setInt(R.id.gym_done, "setBackgroundResource", done ? R.drawable.widget_button_dim : R.drawable.widget_button);
        views.setTextColor(R.id.gym_done, context.getColor(done ? R.color.widget_green : R.color.widget_on_green));
        views.setTextViewText(R.id.gym_done, context.getString(done ? R.string.widget_gym_is_done : R.string.widget_gym_done));
        views.setOnClickPendingIntent(R.id.gym_done, done ? openApp(context) : tap(context, today, "gym", null, true));
        views.setTextColor(R.id.gym_undo, context.getColor(undo ? R.color.widget_text : R.color.widget_off));
        views.setOnClickPendingIntent(R.id.gym_undo, undo ? tap(context, today, "gym", null, false) : openApp(context));

        boolean calendar = width >= CALENDAR_FROM;
        views.setViewVisibility(R.id.gym_month, calendar ? View.VISIBLE : View.GONE);
        if (calendar) views.setImageViewBitmap(R.id.gym_month, month(context, gym, today, (width - 2 * PADDING) / 2, height - 2 * PADDING));
        return views;
    }

    private static Bitmap month(Context context, JSONObject gym, String today, int width, int height) {
        return WidgetArt.month(context, today, width, height, (canvas, paint, day, number, x, y, r) -> {
            float size = r * 0.95f;
            boolean isToday = day.equals(today);
            String status = gym.optString(day);
            paint.setStyle(Paint.Style.FILL);
            if (day.compareTo(today) > 0) {
                paint.setColor(context.getColor(R.color.widget_track));
                canvas.drawCircle(x, y, r * 0.22f, paint);
            } else if (WidgetArt.isGymDay(gym, day)) {
                paint.setColor(context.getColor(R.color.widget_green));
                canvas.drawCircle(x, y, size, paint);
            } else if (status.equals("rest") && !isToday) {
                paint.setColor(context.getColor(R.color.widget_track));
                canvas.drawCircle(x, y, size, paint);
            } else {
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeWidth(r * (isToday ? 0.24f : 0.14f));
                paint.setColor(context.getColor(isToday ? R.color.widget_orange : R.color.widget_ring));
                canvas.drawCircle(x, y, size * 0.92f, paint);
            }
        });
    }
}
