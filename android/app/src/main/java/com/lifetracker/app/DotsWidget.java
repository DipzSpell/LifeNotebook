package com.lifetracker.app;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.text.TextPaint;
import android.text.TextUtils;
import android.widget.RemoteViews;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONObject;

/**
 * A dot for each week of a life, each day of the year, or each day until a goal. Those that are over are white
 * and the one for now has a colour. Counts by the rules of src/lib/lifeCalendar.js, so that it moves on without the app.
 */
public abstract class DotsWidget extends LnWidget {

    public static class Life extends DotsWidget {

        @Override
        Dots dots(Context context, JSONObject data, String today) {
            JSONObject life = data.optJSONObject("life");
            String born = life == null ? "" : life.optString("born");
            if (born.length() != 10 || born.compareTo(today) > 0) return null;
            int years = life.optInt("years", 90);
            String end = day(Integer.parseInt(born.substring(0, 4)) + years, born);
            Dots dots = new Dots(between(born, end) / 7, between(born, today) / 7);
            dots.title = context.getString(R.string.widget_life_title);
            dots.left = context.getResources().getQuantityString(R.plurals.widget_weeks_left, dots.after(), dots.after());
            return dots;
        }

        @Override
        int empty() {
            return R.string.widget_life_none;
        }
    }

    public static class LifeSmall extends Life {}

    public static class LifeLarge extends Life {}

    public static class Year extends DotsWidget {

        @Override
        Dots dots(Context context, JSONObject data, String today) {
            String year = today.substring(0, 4);
            Dots dots = new Dots(between(year + "-01-01", year + "-12-31") + 1, between(year + "-01-01", today));
            dots.title = year;
            dots.left = context.getResources().getQuantityString(R.plurals.widget_days_left, dots.after(), dots.after());
            return dots;
        }
    }

    public static class YearSmall extends Year {}

    public static class YearLarge extends Year {}

    /** Until the date that CountdownWidget shows large. */
    public static class Goal extends DotsWidget {

        /** Longer ones get a dot for each week instead. */
        private static final int MOST_DAYS = 3660;

        @Override
        Dots dots(Context context, JSONObject data, String today) {
            CountdownWidget.Countdown goal = CountdownWidget.first(data.optJSONArray("countdowns"), today);
            if (goal == null) return null;
            String from = goal.from;
            if (goal.yearly) from = WidgetArt.addDays(day(Integer.parseInt(goal.day.substring(0, 4)) - 1, goal.day), 1);
            else if (from.length() != 10 || from.compareTo(today) > 0) from = today;
            int days = between(from, goal.day) + 1;
            int size = days > MOST_DAYS ? 7 : 1;
            Dots dots = new Dots((days + size - 1) / size, between(from, today) / size);
            dots.title = (goal.icon + " " + goal.name).trim();
            dots.named = true;
            dots.left = context.getResources().getQuantityString(R.plurals.widget_days_left, goal.days, goal.days);
            return dots;
        }

        @Override
        int empty() {
            return R.string.widget_countdown_none;
        }

        @Override
        String page() {
            return "/countdowns";
        }
    }

    public static class GoalSmall extends Goal {}

    public static class GoalLarge extends Goal {}

    static final class Dots {

        final int total;
        final int now;
        String title;
        String left;
        /** The title says what it is about, so it is shown on a small widget too. */
        boolean named;

        Dots(int total, int now) {
            this.total = Math.max(1, total);
            this.now = Math.max(0, Math.min(now, this.total));
        }

        int after() {
            return Math.max(0, total - now - 1);
        }

        int percent() {
            return (int) Math.min(100, (now + 1) * 100L / total);
        }
    }

    // In dp
    private static final int PADDING = 14;
    private static final int TITLE = 26;
    private static final int LINE = 22;
    private static final int TITLE_FROM = 200;
    private static final int LARGEST = 36;

    /** Null when something is missing; then empty() says what. */
    abstract Dots dots(Context context, JSONObject data, String today);

    int empty() {
        return R.string.widget_open_app;
    }

    String page() {
        return "/life";
    }

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        if (data == null) return signedOut(context);
        Dots dots = dots(context, data, today);
        if (dots == null) return message(context, empty(), openPage(context, page()));

        int colour = colour(data);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_picture);
        views.setOnClickPendingIntent(android.R.id.background, openPage(context, page()));
        views.setContentDescription(R.id.picture, dots.title + ". " + dots.left + ", " + context.getString(R.string.widget_percent, dots.percent()));
        views.setImageViewBitmap(R.id.picture, WidgetArt.picture(context, width, height, (canvas, paint) -> {
            int ground = context.getColor(R.color.widget_black);
            canvas.drawColor(ground);
            paint(context, canvas, paint, dots, colour, ground, PADDING, PADDING, width - PADDING, height - PADDING, dots.named || height >= TITLE_FROM);
        }));
        return views;
    }

    /** In dp. `ground` is the colour behind it. Also draws LockWallpaper.java. */
    static void paint(Context context, Canvas canvas, Paint paint, Dots dots, int colour, int ground, float left, float top, float right, float bottom, boolean titled) {
        float room = right - left;
        float middle = (left + right) / 2;
        if (titled) {
            TextPaint title = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            title.setTextAlign(Paint.Align.CENTER);
            title.setTextSize(16);
            title.setFakeBoldText(true);
            title.setColor(context.getColor(R.color.widget_text));
            WidgetArt.text(canvas, title, TextUtils.ellipsize(dots.title, title, room, TextUtils.TruncateAt.END).toString(), middle, top + 8);
            top += TITLE;
        }
        line(context, canvas, paint, dots, colour, middle, bottom - 7, room);

        float tall = bottom - LINE - top;
        int columns = columns(dots.total, room, tall);
        int rows = (dots.total + columns - 1) / columns;
        float cell = Math.min(Math.min(room / columns, tall / rows), LARGEST);
        left = middle - cell * columns / 2;
        top += (tall - cell * rows) / 2;
        int over = context.getColor(R.color.widget_text);
        int coming = context.getColor(R.color.widget_dot);
        paint.setStyle(Paint.Style.FILL);
        for (int i = 0; i < dots.total; i++) {
            paint.setColor(i < dots.now ? over : coming);
            if (i != dots.now) canvas.drawCircle(left + (i % columns + 0.5f) * cell, top + (i / columns + 0.5f) * cell, cell * 0.34f, paint);
        }
        if (dots.now == dots.total) return;
        // Last, as among thousands of dots it is larger than its place
        float x = left + (dots.now % columns + 0.5f) * cell;
        float y = top + (dots.now / columns + 0.5f) * cell;
        float r = Math.max(cell * 0.42f, 2.2f);
        paint.setColor(ground);
        if (r > cell / 2) canvas.drawCircle(x, y, r + 1, paint);
        paint.setColor(colour);
        canvas.drawCircle(x, y, r, paint);
    }

    /** "132 days left · 63%", with both in their own colour. */
    private static void line(Context context, Canvas canvas, Paint paint, Dots dots, int colour, float middle, float y, float room) {
        String part = " · " + context.getString(R.string.widget_percent, dots.percent());
        paint.setTextAlign(Paint.Align.LEFT);
        paint.setFakeBoldText(true);
        paint.setTextSize(14);
        float wide = paint.measureText(dots.left + part);
        if (wide > room) paint.setTextSize(14 * room / wide);
        float x = middle - paint.measureText(dots.left + part) / 2;
        paint.setColor(colour);
        WidgetArt.text(canvas, paint, dots.left, x, y);
        x += paint.measureText(dots.left);
        paint.setColor(context.getColor(R.color.widget_text_soft));
        WidgetArt.text(canvas, paint, part, x, y);
    }

    /** As many in a row as makes them largest. */
    private static int columns(int total, float width, float height) {
        int best = 1;
        float size = 0;
        for (int columns = 1; columns <= total; columns++) {
            float cell = Math.min(width / columns, height / ((total + columns - 1) / columns));
            if (cell > size) {
                best = columns;
                size = cell;
            } else if (width / columns < size) {
                break;
            }
        }
        return best;
    }

    /** Of now, as chosen in the app. */
    static int colour(JSONObject data) {
        JSONObject life = data.optJSONObject("life");
        try {
            return Color.parseColor(life == null ? "" : life.optString("colour"));
        } catch (IllegalArgumentException | StringIndexOutOfBoundsException e) {
            return Color.parseColor("#FF8A4C");
        }
    }

    private static int between(String from, String to) {
        return (int) Math.round((WidgetArt.calendar(to).getTimeInMillis() - WidgetArt.calendar(from).getTimeInMillis()) / 86_400_000.0);
    }

    /** The same day in another year; 29 February becomes 1 March. */
    private static String day(int year, String date) {
        Calendar day = WidgetArt.calendar(String.format(Locale.US, "%04d", year) + date.substring(4));
        return String.format(Locale.US, "%04d-%02d-%02d", day.get(Calendar.YEAR), day.get(Calendar.MONTH) + 1, day.get(Calendar.DAY_OF_MONTH));
    }
}
