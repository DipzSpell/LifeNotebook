package com.lifetracker.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import java.text.DateFormatSymbols;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONObject;

/** The parts of the widgets that are drawn: month calendars and the week's gym dots. */
final class WidgetArt {

    /** Draws a whole widget, in dp. */
    interface Painter {
        void paint(Canvas canvas, Paint paint);
    }

    /** Draws one day of a calendar inside a circle of radius r. */
    interface DayPainter {
        void paint(Canvas canvas, Paint paint, String day, int number, float x, float y, float r);
    }

    private WidgetArt() {}

    /** This month, Monday first, as large as fits in width × height dp. */
    static Bitmap month(Context context, String today, int width, int height, DayPainter painter) {
        float dp = context.getResources().getDisplayMetrics().density;
        Calendar first = calendar(today.substring(0, 8) + "01");
        int offset = (first.get(Calendar.DAY_OF_WEEK) + 5) % 7;
        int days = first.getActualMaximum(Calendar.DAY_OF_MONTH);
        int weeks = (offset + days + 6) / 7;

        float cell = Math.min(Math.min(width / 7f, height / (weeks + 0.8f)), 44) * dp;
        cell = Math.max(cell, 8 * dp);
        float top = cell * 0.8f;
        Bitmap bitmap = Bitmap.createBitmap(Math.round(cell * 7), Math.round(top + cell * weeks), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setTextAlign(Paint.Align.CENTER);

        String[] names = DateFormatSymbols.getInstance().getShortWeekdays();
        paint.setTextSize(cell * 0.36f);
        paint.setColor(context.getColor(R.color.widget_text_soft));
        for (int i = 0; i < 7; i++) {
            String name = names[(i + 1) % 7 + 1];
            text(canvas, paint, name.isEmpty() ? "" : name.substring(0, name.offsetByCodePoints(0, 1)), cell * (i + 0.5f), top * 0.4f);
        }
        for (int number = 1; number <= days; number++) {
            int slot = offset + number - 1;
            String day = today.substring(0, 8) + String.format(Locale.US, "%02d", number);
            painter.paint(canvas, paint, day, number, cell * (slot % 7 + 0.5f), top + cell * (slot / 7 + 0.5f), cell * 0.4f);
        }
        return bitmap;
    }

    /** Monday to Sunday: gym days filled, today ringed. */
    static Bitmap gymWeek(Context context, JSONObject gym, String today) {
        float dp = context.getResources().getDisplayMetrics().density;
        Bitmap bitmap = Bitmap.createBitmap(Math.round(7 * 18 * dp), Math.round(18 * dp), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        String day = mondayOf(today);
        for (int i = 0; i < 7; i++, day = addDays(day, 1)) {
            boolean done = isGymDay(gym, day);
            float x = (i + 0.5f) * 18 * dp;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(context.getColor(done ? R.color.widget_green : R.color.widget_green_dim));
            canvas.drawCircle(x, 9 * dp, 5 * dp, paint);
            if (day.equals(today)) {
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeWidth(1.5f * dp);
                paint.setColor(context.getColor(R.color.widget_green));
                canvas.drawCircle(x, 9 * dp, 7.5f * dp, paint);
            }
        }
        return bitmap;
    }

    /** A round glass seen from the side, filled up to `share` with a wave on top. */
    static Bitmap level(Context context, int size, float share) {
        float px = size * context.getResources().getDisplayMetrics().density;
        Bitmap bitmap = Bitmap.createBitmap(Math.round(px), Math.round(px), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(context.getColor(R.color.widget_water_track));
        canvas.drawCircle(px / 2, px / 2, px / 2, paint);
        if (share <= 0) return bitmap;

        float top = px * (1 - Math.min(1, share));
        float wave = share >= 1 ? 0 : px * 0.035f;
        Path water = new Path();
        water.moveTo(0, px);
        water.lineTo(0, top);
        water.cubicTo(px * 0.25f, top - 3 * wave, px * 0.25f, top + 3 * wave, px * 0.5f, top);
        water.cubicTo(px * 0.75f, top - 3 * wave, px * 0.75f, top + 3 * wave, px, top);
        water.lineTo(px, px);
        water.close();
        Path glass = new Path();
        glass.addCircle(px / 2, px / 2, px / 2, Path.Direction.CW);
        water.op(glass, Path.Op.INTERSECT); // clipping would leave a jagged edge
        paint.setColor(context.getColor(R.color.widget_water_fill));
        canvas.drawPath(water, paint);
        return bitmap;
    }

    /** For bars: empty, full, today's, and the letters of today and the other days. */
    static final int[] ON_LIGHT = { R.color.widget_week_track, R.color.widget_week_fill, R.color.widget_week_today, R.color.widget_ink, R.color.widget_ink_soft };
    static final int[] ON_DARK = { R.color.widget_track, R.color.widget_green, R.color.widget_green, R.color.widget_orange, R.color.widget_text_soft };
    static final int[] ON_WATER = { R.color.widget_water_track, R.color.widget_water_fill, R.color.widget_water_button, R.color.widget_text, R.color.widget_water_button };

    static final int[] ON_FOCUS = { R.color.widget_ring_on_black, R.color.widget_green, R.color.widget_green, R.color.widget_text, R.color.widget_text_soft };
    static final int[] ON_STUDY = { R.color.widget_study_track, R.color.widget_study_fill, R.color.widget_study_soft, R.color.widget_text, R.color.widget_study_soft };

    /** Seven bars, 0 to 1 each, over the days' first letters. */
    static Bitmap bars(Context context, float[] shares, int today, int width, int height, int[] colors) {
        float dp = context.getResources().getDisplayMetrics().density;
        Bitmap bitmap = Bitmap.createBitmap(Math.round(width * dp), Math.round(height * dp), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTextSize(13 * dp);
        String[] names = DateFormatSymbols.getInstance().getShortWeekdays();
        float slot = width * dp / 7;
        float bar = Math.min(slot * 0.62f, 34 * dp);
        float bottom = (height - 20) * dp;
        float round = Math.min(bar / 2, 9 * dp);
        for (int i = 0; i < 7; i++) {
            float x = slot * (i + 0.5f);
            paint.setColor(context.getColor(colors[0]));
            canvas.drawRoundRect(x - bar / 2, 0, x + bar / 2, bottom, round, round, paint);
            if (shares[i] > 0) {
                paint.setColor(context.getColor(colors[i == today ? 2 : 1]));
                canvas.drawRoundRect(x - bar / 2, bottom - Math.max(2 * round, bottom * shares[i]), x + bar / 2, bottom, round, round, paint);
            }
            String name = names[(i + 1) % 7 + 1];
            paint.setFakeBoldText(i == today);
            paint.setColor(context.getColor(colors[i == today ? 3 : 4]));
            text(canvas, paint, name.isEmpty() ? "" : name.substring(0, name.offsetByCodePoints(0, 1)), x, (height - 8) * dp);
        }
        return bitmap;
    }

    /** Android limits the memory of a widget's pictures, so a very large one is drawn a little coarser. */
    private static final float MOST_PIXELS = 900_000;
    /** In dp, as in res/drawable/widget_background.xml */
    private static final int CORNER = 28;

    static Bitmap picture(Context context, int width, int height, Painter painter) {
        float dp = context.getResources().getDisplayMetrics().density;
        dp = Math.min(dp, (float) Math.sqrt(MOST_PIXELS / (width * height)));
        Bitmap bitmap = Bitmap.createBitmap(Math.round(width * dp), Math.round(height * dp), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        canvas.scale(dp, dp);
        painter.paint(canvas, new Paint(Paint.ANTI_ALIAS_FLAG));
        // Before Android 12 the home screen doesn't round the corners itself
        Paint corners = new Paint(Paint.ANTI_ALIAS_FLAG);
        Path outside = new Path();
        outside.addRect(-1, -1, width + 1, height + 1, Path.Direction.CW);
        outside.addRoundRect(0, 0, width, height, CORNER, CORNER, Path.Direction.CCW);
        corners.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));
        canvas.drawPath(outside, corners);
        return bitmap;
    }

    static float ringWidth(float r) {
        return r * 0.17f;
    }

    /** A ring filled up to `share`, with two lines of text in it. */
    static void ring(Context context, Canvas canvas, Paint paint, float x, float y, float r, float share, int track, String large, String small) {
        float middle = r - ringWidth(r) / 2;
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeWidth(ringWidth(r));
        paint.setColor(context.getColor(track));
        canvas.drawCircle(x, y, middle, paint);
        paint.setColor(context.getColor(R.color.widget_green));
        if (share > 0) canvas.drawArc(x - middle, y - middle, x + middle, y + middle, -90, 360 * share, false, paint);
        paint.setTextAlign(Paint.Align.CENTER);
        float room = (r - ringWidth(r)) * 1.6f;
        paint.setColor(context.getColor(R.color.widget_text));
        paint.setFakeBoldText(true);
        fit(paint, large, r * 0.46f, room);
        text(canvas, paint, large, x, y - r * 0.12f);
        paint.setFakeBoldText(false);
        fit(paint, small, r * 0.25f, room * 0.92f);
        text(canvas, paint, small, x, y + r * 0.26f);
    }

    private static void fit(Paint paint, String text, float size, float room) {
        paint.setTextSize(size);
        float wide = paint.measureText(text);
        if (wide > room) paint.setTextSize(size * room / wide);
    }

    static void text(Canvas canvas, Paint paint, String text, float x, float y) {
        paint.setStyle(Paint.Style.FILL);
        canvas.drawText(text, x, y - (paint.ascent() + paint.descent()) / 2, paint);
    }

    static boolean isGymDay(JSONObject gym, String day) {
        String status = gym == null ? "" : gym.optString(day);
        return status.equals("done") || status.equals("workout");
    }

    /** Gym days in the week of that day. */
    static int gymDays(JSONObject gym, String today) {
        int done = 0;
        String day = mondayOf(today);
        for (int i = 0; i < 7; i++, day = addDays(day, 1)) if (isGymDay(gym, day)) done++;
        return done;
    }

    static String mondayOf(String day) {
        return addDays(day, -((calendar(day).get(Calendar.DAY_OF_WEEK) + 5) % 7));
    }

    static String addDays(String day, int days) {
        Calendar date = calendar(day);
        date.add(Calendar.DAY_OF_MONTH, days);
        return String.format(Locale.US, "%04d-%02d-%02d", date.get(Calendar.YEAR), date.get(Calendar.MONTH) + 1, date.get(Calendar.DAY_OF_MONTH));
    }

    /** Noon on that day, so a clock change can't move it to another one. */
    static Calendar calendar(String day) {
        Calendar date = Calendar.getInstance();
        date.set(Integer.parseInt(day.substring(0, 4)), Integer.parseInt(day.substring(5, 7)) - 1, Integer.parseInt(day.substring(8, 10)), 12, 0, 0);
        return date;
    }
}
