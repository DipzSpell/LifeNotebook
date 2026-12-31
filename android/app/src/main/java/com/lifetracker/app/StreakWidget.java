package com.lifetracker.app;

import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** The longest running streak in big numbers, and the ones behind it; below it when the widget is tall. */
public class StreakWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends StreakWidget {}

    public static class Large extends StreakWidget {}

    // In dp, matching res/layout/widget_streak.xml and widget_streak_row.xml
    private static final int PADDING = 14;
    private static final int ROW_HEIGHT = 32;

    private static final int TALL_HEAD = 2 * 16 + 112;

    private static final int LIST_FROM = 230;
    private static final int TALL_FROM = 250;
    private static final int LONG_NAME_FROM = 132;

    private static final class Streak {

        final String name;
        final int count;
        final boolean weeks;

        Streak(String name, int count, boolean weeks) {
            this.name = name;
            this.count = count;
            this.weeks = weeks;
        }

        int days() {
            return weeks ? count * 7 : count;
        }

        String text(Context context) {
            return context.getResources().getQuantityString(weeks ? R.plurals.widget_weeks : R.plurals.widget_days, count, count);
        }
    }

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject log = data == null ? null : data.optJSONObject("log");
        if (log == null || log.optJSONObject(today) == null) return signedOut(context);

        boolean tall = height >= TALL_FROM;
        RemoteViews views = new RemoteViews(context.getPackageName(), tall ? R.layout.widget_streak_tall : R.layout.widget_streak);
        views.setOnClickPendingIntent(android.R.id.background, openApp(context));

        List<Streak> streaks = new ArrayList<>();
        JSONArray habits = data.optJSONArray("habits");
        for (int i = 0; habits != null && i < habits.length(); i++) {
            JSONObject habit = habits.optJSONObject(i);
            JSONObject streak = habit == null ? null : habit.optJSONObject("streak");
            if (streak == null) continue; // saved by an older version of the app
            int count = count(data, streak, log, habit.optString("id"), data.optString("today"), today);
            if (count > 0) streaks.add(new Streak((habit.optString("icon") + " " + habit.optString("name")).trim(), count, streak.optBoolean("weeks")));
        }
        streaks.sort((a, b) -> b.days() - a.days());

        boolean any = !streaks.isEmpty();
        views.setViewVisibility(R.id.streak_count, any ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.streak_count, any ? streaks.get(0).text(context) : "");
        views.setTextViewText(R.id.streak_name, any ? streaks.get(0).name : context.getString(R.string.widget_streak_none));

        views.setInt(R.id.streak_name, "setMaxLines", height >= LONG_NAME_FROM ? 2 : 1);

        boolean list = (tall || width >= LIST_FROM) && streaks.size() > 1;
        views.setViewVisibility(R.id.streak_rows, list ? View.VISIBLE : View.GONE);
        views.removeAllViews(R.id.streak_rows);
        int rows = Math.max(1, (height - (tall ? TALL_HEAD : 2 * PADDING)) / ROW_HEIGHT);
        for (int i = 1; list && i < streaks.size() && i <= rows; i++) {
            RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_streak_row);
            row.setTextViewText(R.id.streak_row_name, streaks.get(i).name);
            row.setTextViewText(R.id.streak_row_count, streaks.get(i).text(context));
            views.addView(R.id.streak_rows, row);
        }
        return views;
    }

    /**
     * The app gives the streak without the day it was sent on. That day and the
     * ones since are counted here, by the rules of src/lib/habits.js.
     */
    private static int count(JSONObject data, JSONObject streak, JSONObject log, String id, String sent, String today) {
        int count = streak.optInt("before");
        if (streak.optBoolean("weeks") || sent.isEmpty()) return count;
        int freezes = streak.optInt("freezes");
        for (String day = sent; day.compareTo(today) <= 0; day = WidgetArt.addDays(day, 1)) {
            JSONObject logged = log.optJSONObject(day);
            if (logged == null || !logged.has(id)) continue; // not planned for that day
            if (logged.optInt(id) == 1) count++;
            else if (count == 0 || day.equals(today) && !WidgetStore.isMissed(data, today, id)) continue; // still time to do it
            else if (freezes > 0) freezes--;
            else count = 0;
        }
        return count;
    }
}
