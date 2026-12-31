package com.lifetracker.app;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import android.widget.RemoteViews;
import java.util.Calendar;
import org.json.JSONObject;

/** A ring that fills up to the daily study goal. Wider: with a little notebook that studies, rests and celebrates too. */
public class StudyGoalWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends StudyGoalWidget {}

    public static class Large extends StudyGoalWidget {}

    private enum Mood { READY, STUDYING, RESTING, SLEEPING, HAPPY }

    private static final int PADDING = 14;
    private static final int NIGHT_FROM = 22;
    private static final int NIGHT_UNTIL = 5;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject study = data == null ? null : data.optJSONObject("study");
        if (study == null) return signedOut(context);

        int goal = StudyData.goal(study);
        int minutes = StudyData.minutes(study, today);
        JSONObject timer = study.optJSONObject("timer");
        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        boolean night = hour >= NIGHT_FROM || hour < NIGHT_UNTIL;
        Mood mood = timer != null && timer.optBoolean("focus") ? Mood.STUDYING
            : timer != null ? Mood.RESTING
            : minutes >= goal ? Mood.HAPPY
            : night ? Mood.SLEEPING : Mood.READY;
        String time = StudyWidget.text(context, minutes);
        String of = context.getString(R.string.widget_goal_of, StudyWidget.text(context, goal));
        String says = mood == Mood.STUDYING ? context.getString(R.string.widget_goal_studying)
            : mood == Mood.RESTING ? context.getString(R.string.widget_goal_resting)
            : mood == Mood.HAPPY ? context.getString(R.string.widget_goal_reached)
            : mood == Mood.SLEEPING ? context.getString(R.string.widget_goal_sleeping)
            : minutes == 0 ? context.getString(R.string.widget_goal_ready)
            : context.getString(R.string.widget_goal_left, StudyWidget.text(context, goal - minutes));

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_picture);
        views.setOnClickPendingIntent(android.R.id.background, openPage(context, "/study"));
        views.setContentDescription(R.id.picture, time + " " + of + ". " + says);
        views.setImageViewBitmap(R.id.picture, WidgetArt.picture(context, width, height, (canvas, paint) -> {
            sky(canvas, paint, width, height, night, mood == Mood.HAPPY);
            float share = Math.min(1f, minutes / (float) goal);
            if (width < SMALL) {
                float r = Math.min(width, height) / 2f - PADDING;
                WidgetArt.ring(context, canvas, paint, width / 2f, height / 2f, r, share, R.color.widget_ring_on_sky, time, of);
                return;
            }
            boolean tall = height > width * 0.85f;
            float r = Math.min(tall ? width * 0.24f : width * 0.19f, (height - 2 * PADDING - 24) / 2f);
            WidgetArt.ring(context, canvas, paint, PADDING + r, PADDING + r, r, share, R.color.widget_ring_on_sky, time, of);
            float body = Math.min(height * 0.5f, width * 0.32f);
            notebook(context, canvas, paint, width - PADDING - body * 0.62f, height - body * 0.62f, body, mood);
            paint.setTextAlign(Paint.Align.LEFT);
            paint.setColor(context.getColor(R.color.widget_text));
            paint.setFakeBoldText(true);
            paint.setTextSize(tall ? 19 : 15);
            float room = width - 2 * PADDING - body * 1.35f;
            float wide = paint.measureText(says);
            if (wide > room) paint.setTextSize(paint.getTextSize() * room / wide);
            canvas.drawText(says, PADDING, height - PADDING - 3, paint);
            paint.setFakeBoldText(false);
        }));
        return views;
    }

    private static void sky(Canvas canvas, Paint paint, float w, float h, boolean night, boolean happy) {
        int top = night ? 0xFF070B2A : happy ? 0xFF0B5D56 : 0xFF3B2AA8;
        int bottom = night ? 0xFF1D2C63 : happy ? 0xFF1E9C7C : 0xFF8A5BE0;
        paint.setStyle(Paint.Style.FILL);
        paint.setShader(new LinearGradient(0, 0, 0, h, top, bottom, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, w, h, paint);
        paint.setShader(null);
        if (w >= SMALL) {
            float sunX = w * 0.86f;
            float sunY = h * 0.17f;
            float r = Math.min(w, h) * 0.075f;
            paint.setColor(night ? 0xFFF3E9C6 : 0xFFFFD166);
            canvas.drawCircle(sunX, sunY, r, paint);
            if (night) { // a bite out of it makes the moon
                paint.setColor(0xFF0B1033);
                canvas.drawCircle(sunX + r * 0.5f, sunY - r * 0.3f, r * 0.9f, paint);
                float[][] stars = { { .52f, .12f }, { .6f, .3f }, { .7f, .1f }, { .74f, .33f }, { .95f, .36f }, { .47f, .4f }, { .66f, .2f } };
                paint.setColor(0xCCFFFFFF);
                for (int i = 0; i < stars.length; i++) canvas.drawCircle(w * stars[i][0], h * stars[i][1], i % 2 == 0 ? 1.4f : 0.9f, paint);
            }
        }
        paint.setColor(night ? 0xFF050820 : happy ? 0xFF084A45 : 0xFF2A1D7D);
        canvas.drawOval(-w * 0.2f, h * 0.84f, w * 1.2f, h * 1.3f, paint);
    }

    /** Drawn around its middle; `size` is its height. */
    private static void notebook(Context context, Canvas canvas, Paint paint, float x, float y, float size, Mood mood) {
        canvas.save();
        canvas.translate(x, y);
        canvas.scale(size / 100f, size / 100f);
        if (mood == Mood.SLEEPING) canvas.rotate(-6);
        paint.setStyle(Paint.Style.FILL);
        int cover = 0xFFFFB627;
        int dark = 0xFFD98A00;
        int ink = 0xFF3A2300;

        // Legs, then arms: up when happy
        paint.setColor(dark);
        canvas.drawRoundRect(-20, 40, -7, 60, 6, 6, paint);
        canvas.drawRoundRect(9, 40, 22, 60, 6, 6, paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeWidth(9);
        float hand = mood == Mood.HAPPY ? -24 : 24;
        canvas.drawLine(-34, 8, -50, 8 + hand, paint);
        canvas.drawLine(36, 8, 52, 8 + hand, paint);

        // Pages behind the cover, the cover, its spine and rings
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(0xFFFFF6DC);
        canvas.drawRoundRect(-30, -46, 42, 46, 9, 9, paint);
        paint.setColor(cover);
        canvas.drawRoundRect(-36, -48, 37, 46, 9, 9, paint);
        paint.setColor(dark);
        canvas.drawRoundRect(-36, -48, -24, 46, 7, 7, paint);
        paint.setColor(0xFFFFF6DC);
        for (int i = 0; i < 4; i++) canvas.drawRoundRect(-41, -36 + i * 22, -27, -31 + i * 22, 2.5f, 2.5f, paint);

        // Face
        paint.setColor(0x66FF5C7A);
        canvas.drawCircle(-12, 8, 6, paint);
        canvas.drawCircle(26, 8, 6, paint);
        paint.setColor(ink);
        boolean closed = mood == Mood.SLEEPING || mood == Mood.HAPPY || mood == Mood.RESTING;
        if (closed) {
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(3.4f);
            boolean up = mood == Mood.HAPPY;
            canvas.drawArc(-13, up ? -9 : -14, -1, up ? 3 : -2, up ? 180 : 0, 180, false, paint);
            canvas.drawArc(15, up ? -9 : -14, 27, up ? 3 : -2, up ? 180 : 0, 180, false, paint);
        } else {
            canvas.drawCircle(-7, -5, 4.6f, paint);
            canvas.drawCircle(21, -5, 4.6f, paint);
            paint.setColor(0xFFFFFFFF);
            canvas.drawCircle(-5.4f, -6.6f, 1.6f, paint);
            canvas.drawCircle(22.6f, -6.6f, 1.6f, paint);
            paint.setColor(ink);
        }
        if (mood == Mood.STUDYING) { // glasses
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(2.6f);
            canvas.drawCircle(-7, -5, 10.5f, paint);
            canvas.drawCircle(21, -5, 10.5f, paint);
            canvas.drawLine(3.5f, -6, 10.5f, -6, paint);
        }
        paint.setStrokeWidth(3.4f);
        if (mood == Mood.HAPPY) {
            paint.setStyle(Paint.Style.FILL);
            canvas.drawArc(-2, 4, 16, 22, 0, 180, true, paint);
        } else if (mood == Mood.SLEEPING) {
            paint.setStyle(Paint.Style.FILL);
            canvas.drawCircle(7, 14, 3.6f, paint);
        } else {
            paint.setStyle(Paint.Style.STROKE);
            canvas.drawArc(0, 5, 14, 16, 20, 140, false, paint);
        }

        paint.setStyle(Paint.Style.FILL);
        if (mood == Mood.SLEEPING) {
            Path cap = new Path();
            cap.moveTo(-34, -44);
            cap.quadTo(2, -92, 56, -46);
            cap.quadTo(30, -56, 36, -44);
            cap.close();
            paint.setColor(0xFF6FA8FF);
            canvas.drawPath(cap, paint);
            paint.setColor(0xFFFFFFFF);
            canvas.drawRoundRect(-39, -50, 40, -40, 5, 5, paint);
            canvas.drawCircle(56, -44, 6, paint);
            paint.setColor(0xFFA9C8FF);
            paint.setFakeBoldText(true);
            paint.setTextAlign(Paint.Align.CENTER);
            for (int i = 0; i < 3; i++) {
                paint.setTextSize(12 + 5 * i);
                canvas.drawText("z", -48 - 9 * i, -40 - 13 * i, paint);
            }
        } else if (mood == Mood.RESTING) { // a cup of tea
            paint.setColor(0xFFFFFFFF);
            canvas.drawRoundRect(43, 20, 64, 38, 5, 5, paint);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(3);
            canvas.drawCircle(65, 28, 5, paint);
            canvas.drawLine(50, 14, 50, 8, paint);
            canvas.drawLine(57, 14, 57, 6, paint);
        } else if (mood == Mood.HAPPY) {
            int[] colors = { 0xFFFFE066, 0xFFFF8FB8, 0xFF8FD3FF, 0xFFFFFFFF };
            float[][] bits = { { -52, -46 }, { -34, -66 }, { -8, -62 }, { 18, -70 }, { 42, -60 }, { 60, -40 }, { -62, -24 }, { 66, -14 } };
            for (int i = 0; i < bits.length; i++) {
                paint.setColor(colors[i % colors.length]);
                canvas.drawCircle(bits[i][0], bits[i][1], i % 2 == 0 ? 3.4f : 2.4f, paint);
            }
        }
        paint.setFakeBoldText(false);
        paint.setStyle(Paint.Style.FILL);
        canvas.restore();
    }
}
