package com.lifetracker.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.text.format.DateFormat;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Calendar;
import java.util.Iterator;
import java.util.Locale;
import org.json.JSONObject;

/** Mistake days this month. Small: only the calendar. Medium: the count and buttons for today too. Large: also the last six months. See mistakeSnapshot in src/lib/mistakes.js. */
public class MistakesWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends MistakesWidget {}

    public static class Large extends MistakesWidget {}

    // In dp, matching res/layout/widget_mistakes.xml and widget_mistakes_tall.xml
    private static final int PADDING = 14;
    private static final int TALL_FRAME = 2 * PADDING + 58 + 50;
    private static final int BARS = 78;
    private static final int BARS_GAP = 10;

    private static final int TALL_FROM = 250;
    private static final int BARS_FROM = TALL_FRAME + BARS + BARS_GAP + 140;
    private static final int SINCE_FROM = 150;
    private static final int LONG_TEXT_FROM = 270;
    private static final int MONTHS = 6;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject mistakes = data == null ? null : data.optJSONObject("mistakes");
        if (mistakes == null) return signedOut(context);
        JSONObject days = mistakes.optJSONObject("days");
        JSONObject months = mistakes.optJSONObject("months");
        if (days == null || months == null) return signedOut(context);

        boolean tall = height >= TALL_FROM && width < height * 1.2;
        boolean small = !tall && width < SMALL;
        int inside = width - 2 * PADDING;
        RemoteViews views = new RemoteViews(context.getPackageName(), small ? R.layout.widget_month : tall ? R.layout.widget_mistakes_tall : R.layout.widget_mistakes);
        views.setOnClickPendingIntent(android.R.id.background, openPage(context, "/mistakes"));

        int count = months.optInt(today.substring(0, 7));
        String label = context.getString(R.string.widget_mistakes_in, DateFormat.format("LLL", WidgetArt.calendar(today)));
        boolean bars = tall && height >= BARS_FROM;
        int room = height - (tall ? TALL_FRAME : 2 * PADDING) - (bars ? BARS + BARS_GAP : 0);
        views.setImageViewBitmap(R.id.gym_month, month(context, days, today, tall || small ? inside : (inside - PADDING) / 2, room));
        views.setContentDescription(R.id.gym_month, label + ": " + count);
        if (small) return views;

        views.setTextViewText(R.id.mistakes_label, label);
        views.setTextViewText(R.id.mistakes_count, String.valueOf(count));
        if (height < SINCE_FROM) views.setTextViewTextSize(R.id.mistakes_count, TypedValue.COMPLEX_UNIT_SP, 24);

        int since = daysSince(days, today);
        String sinceText = since < 0 ? "" : since == 0 ? context.getString(tall ? R.string.widget_mistakes_today : R.string.widget_mistakes_last_today) : context.getResources().getQuantityString(R.plurals.widget_days, since, since);
        views.setTextViewText(R.id.mistakes_since, since <= 0 || tall ? sinceText : context.getString(R.string.widget_mistakes_since, sinceText));
        views.setViewVisibility(R.id.mistakes_since, since >= 0 && (tall || height >= SINCE_FROM) ? View.VISIBLE : View.GONE);

        // Undo takes back what has no note; the app is the place to delete the others
        boolean undo = mistakes.optString("today").equals(today) && mistakes.optInt("undo") > 0;
        views.setTextViewText(R.id.mistakes_add, context.getString(tall && width >= LONG_TEXT_FROM ? R.string.widget_mistakes_add : R.string.widget_mistakes_add_short));
        views.setOnClickPendingIntent(R.id.mistakes_add, tap(context, today, "mistake", null, true));
        views.setTextColor(R.id.mistakes_undo, context.getColor(undo ? R.color.widget_text : R.color.widget_off));
        views.setOnClickPendingIntent(R.id.mistakes_undo, undo ? tap(context, today, "mistake", null, false) : openPage(context, "/mistakes"));

        if (tall) {
            views.setTextViewText(R.id.mistakes_since_label, context.getString(since == 0 ? R.string.widget_mistakes_last : R.string.widget_mistakes_since_label));
            views.setViewVisibility(R.id.mistakes_since_label, since < 0 ? View.GONE : View.VISIBLE);
            views.setViewVisibility(R.id.mistakes_bars, bars ? View.VISIBLE : View.GONE);
            if (bars) views.setImageViewBitmap(R.id.mistakes_bars, bars(context, months, today, inside));
        }
        return views;
    }

    /** Whole days since the last one, 0 when it was today, negative without any. */
    private static int daysSince(JSONObject days, String today) {
        String last = "";
        for (Iterator<String> keys = days.keys(); keys.hasNext(); ) {
            String day = keys.next();
            if (days.optInt(day) > 0 && day.compareTo(last) > 0 && day.compareTo(today) <= 0) last = day;
        }
        if (last.isEmpty()) return -1;
        return (int) Math.round((WidgetArt.calendar(today).getTimeInMillis() - WidgetArt.calendar(last).getTimeInMillis()) / 86_400_000.0);
    }

    private static Bitmap month(Context context, JSONObject days, String today, int width, int height) {
        return WidgetArt.month(context, today, width, height, (canvas, paint, day, number, x, y, r) -> {
            int count = days.optInt(day);
            boolean isToday = day.equals(today);
            boolean future = day.compareTo(today) > 0;
            float size = r * 1.05f;
            if (count > 0) {
                paint.setStyle(Paint.Style.FILL);
                paint.setColor(context.getColor(count > 1 ? R.color.widget_mistake_two : R.color.widget_mistake));
                canvas.drawCircle(x, y, size, paint);
            }
            if (isToday) {
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeWidth(r * 0.16f);
                paint.setColor(context.getColor(R.color.widget_orange));
                canvas.drawCircle(x, y, size, paint);
            }
            paint.setTextSize(r * 0.95f);
            paint.setFakeBoldText(count > 0 || isToday);
            paint.setColor(context.getColor(count > 1 ? R.color.widget_ink : future ? R.color.widget_off : R.color.widget_text));
            WidgetArt.text(canvas, paint, String.valueOf(number), x, y);
        });
    }

    /** The last six months: the count over each bar, the month's name under it. */
    private static Bitmap bars(Context context, JSONObject months, String today, int width) {
        float dp = context.getResources().getDisplayMetrics().density;
        Bitmap bitmap = Bitmap.createBitmap(Math.round(width * dp), Math.round(BARS * dp), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTextSize(12 * dp);
        Calendar month = WidgetArt.calendar(today.substring(0, 8) + "01");
        month.add(Calendar.MONTH, 1 - MONTHS);
        int[] counts = new int[MONTHS];
        String[] names = new String[MONTHS];
        int most = 1;
        for (int i = 0; i < MONTHS; i++, month.add(Calendar.MONTH, 1)) {
            counts[i] = months.optInt(String.format(Locale.US, "%04d-%02d", month.get(Calendar.YEAR), month.get(Calendar.MONTH) + 1));
            names[i] = DateFormat.format("LLL", month).toString();
            most = Math.max(most, counts[i]);
        }
        float slot = width * dp / MONTHS;
        float bar = Math.min(slot * 0.6f, 34 * dp);
        float bottom = (BARS - 18) * dp;
        float full = bottom - 17 * dp;
        for (int i = 0; i < MONTHS; i++) {
            float x = slot * (i + 0.5f);
            float top = bottom - Math.max(3 * dp, full * counts[i] / most);
            float round = Math.min(4 * dp, (bottom - top) / 2);
            boolean now = i == MONTHS - 1;
            paint.setColor(context.getColor(counts[i] == 0 ? R.color.widget_track : now ? R.color.widget_mistake_two : R.color.widget_mistake));
            canvas.drawRoundRect(x - bar / 2, top, x + bar / 2, bottom, round, round, paint);
            paint.setFakeBoldText(true);
            paint.setColor(context.getColor(R.color.widget_text));
            WidgetArt.text(canvas, paint, String.valueOf(counts[i]), x, top - 8 * dp);
            paint.setFakeBoldText(now);
            paint.setColor(context.getColor(now ? R.color.widget_text : R.color.widget_text_soft));
            WidgetArt.text(canvas, paint, names[i], x, (BARS - 8) * dp);
        }
        return bitmap;
    }
}
