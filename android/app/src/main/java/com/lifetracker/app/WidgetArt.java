package com.lifetracker.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import java.text.DateFormatSymbols;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONObject;

/** The parts of the widgets that are drawn: month calendars and the week's gym dots. */
final class WidgetArt {

    /** Draws one day of a calendar inside a circle of radius r. */
    interface DayPainter {
        void paint(Canvas canvas, Paint paint, String day, int number, float x, float y, float r);
    }

    private WidgetArt() {}

    /** This month, Monday first, as large as fits in width × height dp. */
    static Bitmap month(Context context, String today, int width, int height, DayPainter painter) {
        float dp = context.getResources().getDisplayMetrics().density;
        Calendar first = Calendar.getInstance();
        first.set(Calendar.DAY_OF_MONTH, 1);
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

    static void text(Canvas canvas, Paint paint, String text, float x, float y) {
        paint.setStyle(Paint.Style.FILL);
        canvas.drawText(text, x, y - (paint.ascent() + paint.descent()) / 2, paint);
    }

    static boolean isGymDay(JSONObject gym, String day) {
        String status = gym == null ? "" : gym.optString(day);
        return status.equals("done") || status.equals("workout");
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
