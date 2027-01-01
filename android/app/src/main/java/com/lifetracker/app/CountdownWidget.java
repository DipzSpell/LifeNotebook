package com.lifetracker.app;

import android.content.Context;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.RelativeSizeSpan;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Days left until a date in big numbers, and the dates after it; below it when the widget is tall. Counts by the rules of src/lib/countdowns.js. */
public class CountdownWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends CountdownWidget {}

    public static class Large extends CountdownWidget {}

    // In dp, matching res/layout/widget_countdown.xml and widget_countdown_row.xml
    private static final int PADDING = 14;
    private static final int ROW_HEIGHT = 44;

    private static final int TALL_HEAD = 2 * 16 + 144;

    private static final int LIST_FROM = 230;
    private static final int TALL_FROM = 250;
    private static final int ICON_FROM = 119;
    private static final int DATE_FROM = 139;
    private static final int LONG_NAME_FROM = 161;

    static final class Countdown {

        final String icon;
        final String name;
        final String day;
        /** The day it is counted from, for DotsWidget. */
        final String from;
        final boolean yearly;
        final int days;
        final boolean first;

        Countdown(JSONObject saved, String today) {
            icon = saved.optString("icon");
            name = saved.optString("name");
            first = saved.optBoolean("first");
            from = saved.optString("from");
            yearly = saved.optBoolean("yearly");
            day = next(saved.optString("date"), yearly, today);
            days = (int) Math.round((WidgetArt.calendar(day).getTimeInMillis() - WidgetArt.calendar(today).getTimeInMillis()) / 86_400_000.0);
        }

        String text(Context context) {
            return days == 0 ? context.getString(R.string.widget_countdown_today) : context.getResources().getQuantityString(R.plurals.widget_days, days, days);
        }
    }

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONArray saved = data == null ? null : data.optJSONArray("countdowns");
        if (saved == null) return signedOut(context);

        boolean tall = height >= TALL_FROM;
        RemoteViews views = new RemoteViews(context.getPackageName(), tall ? R.layout.widget_countdown_tall : R.layout.widget_countdown);
        views.setOnClickPendingIntent(android.R.id.background, openPage(context, "/countdowns"));

        List<Countdown> list = coming(saved, today);

        boolean any = !list.isEmpty();
        Countdown main = any ? list.get(0) : null;
        views.setViewVisibility(R.id.countdown_icon, height >= ICON_FROM ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.countdown_icon, any ? main.icon : "📅");
        views.setViewVisibility(R.id.countdown_days, any ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.countdown_days, any ? big(main.text(context), main.days) : "");
        views.setTextViewText(R.id.countdown_name, any ? main.name : context.getString(R.string.widget_countdown_none));
        views.setInt(R.id.countdown_name, "setMaxLines", height >= LONG_NAME_FROM || !any ? 2 : 1);
        views.setViewVisibility(R.id.countdown_date, any && height >= DATE_FROM ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.countdown_date, any ? TodayWidget.date(main.day, "EEEdMMMyyyy") : "");

        boolean more = (tall || width >= LIST_FROM) && list.size() > 1;
        views.setViewVisibility(R.id.countdown_rows, more ? View.VISIBLE : View.GONE);
        views.removeAllViews(R.id.countdown_rows);
        int rows = Math.max(1, (height - (tall ? TALL_HEAD : 2 * PADDING)) / ROW_HEIGHT);
        for (int i = 1; more && i < list.size() && i <= rows; i++) {
            RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_countdown_row);
            row.setTextViewText(R.id.countdown_row_name, (list.get(i).icon + " " + list.get(i).name).trim());
            String days = list.get(i).text(context);
            row.setTextViewText(R.id.countdown_row_days, tall ? days + " · " + TodayWidget.date(list.get(i).day, "dMMM") : days);
            views.addView(R.id.countdown_rows, row);
        }
        return views;
    }

    /** What is still to come: the one to show first leads, then the nearest. */
    private static List<Countdown> coming(JSONArray saved, String today) {
        List<Countdown> list = new ArrayList<>();
        for (int i = 0; i < saved.length(); i++) {
            JSONObject one = saved.optJSONObject(i);
            if (one == null || one.optString("date").length() != 10) continue;
            Countdown countdown = new Countdown(one, today);
            if (countdown.days >= 0) list.add(countdown);
        }
        list.sort((a, b) -> a.first != b.first ? (a.first ? -1 : 1) : a.days - b.days);
        return list;
    }

    /** Null without one. */
    static Countdown first(JSONArray saved, String today) {
        List<Countdown> list = saved == null ? new ArrayList<>() : coming(saved, today);
        return list.isEmpty() ? null : list.get(0);
    }

    /** A large number with small letters, so that both fit in half a widget. */
    private static CharSequence big(String text, int days) {
        SpannableString result = new SpannableString(text);
        for (int i = 0; i < text.length(); i++) {
            float size = Character.isDigit(text.charAt(i)) ? (days < 1000 ? 1f : days < 10000 ? 0.75f : 0.6f) : days == 0 ? 0.7f : 0.55f;
            result.setSpan(new RelativeSizeSpan(size), i, i + 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        return result;
    }

    /** A yearly date that has been comes again; 29 February is 1 March in other years. */
    private static String next(String date, boolean yearly, String today) {
        if (!yearly || date.compareTo(today) >= 0) return date;
        int year = Integer.parseInt(today.substring(0, 4));
        String thisYear = inYear(date, year);
        return thisYear.compareTo(today) >= 0 ? thisYear : inYear(date, year + 1);
    }

    private static String inYear(String date, int year) {
        Calendar day = WidgetArt.calendar(String.format(Locale.US, "%04d", year) + date.substring(4));
        return String.format(Locale.US, "%04d-%02d-%02d", day.get(Calendar.YEAR), day.get(Calendar.MONTH) + 1, day.get(Calendar.DAY_OF_MONTH));
    }
}
