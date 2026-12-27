package com.lifetracker.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/** Home screen widget: today's habits and water, each one tap. */
public class TodayWidget extends AppWidgetProvider {

    private static final String ACTION_HABIT = "com.lifetracker.app.widget.HABIT";
    private static final String ACTION_WATER = "com.lifetracker.app.widget.WATER";

    // Heights in dp, matching res/layout/widget_today.xml and widget_habit.xml
    private static final int FRAME_HEIGHT = 112;
    private static final int ROW_HEIGHT = 44;
    private static final int MAX_ROWS = 12;

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (int id : manager.getAppWidgetIds(new ComponentName(context, TodayWidget.class))) draw(context, manager, id);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) draw(context, manager, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        draw(context, manager, id);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (!ACTION_HABIT.equals(action) && !ACTION_WATER.equals(action)) {
            super.onReceive(context, intent);
            return;
        }
        Uri tap = intent.getData();
        String date = tap == null ? null : tap.getQueryParameter("date");
        // Drawn before midnight and tapped after: show the new day, count nothing
        if (WidgetStore.today().equals(date)) {
            if (ACTION_WATER.equals(action)) WidgetStore.tapWater(context, date);
            else WidgetStore.tapHabit(context, date, tap.getQueryParameter("id"), tap.getBooleanQueryParameter("done", true));
        }
        refresh(context);
    }

    private static void draw(Context context, AppWidgetManager manager, int widgetId) {
        String today = WidgetStore.today();
        WidgetStore.Day day = WidgetStore.day(context, today);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today);
        views.setOnClickPendingIntent(android.R.id.background, openApp(context));
        views.removeAllViews(R.id.widget_habits);

        boolean ready = day != null;
        views.setViewVisibility(R.id.widget_water, ready ? View.VISIBLE : View.GONE);
        boolean empty = !ready || day.habits.length() == 0;
        views.setViewVisibility(R.id.widget_message, empty ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.widget_message, context.getString(ready ? R.string.widget_nothing : R.string.widget_open_app));
        views.setTextViewText(R.id.widget_count, "");

        if (ready) {
            drawHabits(context, views, day, today, rowsThatFit(context, manager, widgetId));
            views.setTextViewText(R.id.widget_glasses, context.getString(R.string.widget_glasses, day.water, day.waterGoal));
            views.setContentDescription(R.id.widget_glasses, context.getString(R.string.widget_glasses_spoken, day.water, day.waterGoal));
            views.setOnClickPendingIntent(R.id.widget_add_water, tap(context, ACTION_WATER, new Uri.Builder().scheme("lnbook").authority("water").appendQueryParameter("date", today).build()));
        }
        manager.updateAppWidget(widgetId, views);
    }

    private static void drawHabits(Context context, RemoteViews views, WidgetStore.Day day, String today, int rows) {
        List<JSONObject> all = new ArrayList<>();
        int done = 0;
        int total = 0;
        for (int i = 0; i < day.habits.length(); i++) {
            JSONObject habit = day.habits.optJSONObject(i);
            if (habit == null) continue;
            boolean isDone = habit.optBoolean("done");
            all.add(habit);
            if (isDone) done++;
            if (isDone || habit.optBoolean("due", true)) total++;
        }
        if (total > 0) views.setTextViewText(R.id.widget_count, context.getString(R.string.widget_count, done, total));

        // When some don't fit, what's left to do comes first. That order ignores
        // taps, so a row never moves away under the finger, until every row on
        // show is done and there is more to do.
        List<JSONObject> shown = all;
        if (all.size() > rows) {
            shown = openFirst(all, "wasDone").subList(0, rows);
            boolean finished = true;
            for (JSONObject habit : shown) finished &= habit.optBoolean("done");
            if (finished) shown = openFirst(all, "done").subList(0, rows);
        }

        for (JSONObject habit : shown) {
            boolean isDone = habit.optBoolean("done");
            String name = habit.optString("name");
            RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_habit);
            row.setTextViewText(R.id.habit_icon, habit.optString("icon"));
            row.setTextViewText(R.id.habit_name, name);
            row.setImageViewResource(R.id.habit_check, isDone ? R.drawable.widget_check_on : R.drawable.widget_check_off);
            row.setContentDescription(R.id.habit_row, context.getString(isDone ? R.string.widget_habit_done : R.string.widget_habit_open, name));
            Uri data = new Uri.Builder().scheme("lnbook").authority("habit")
                .appendQueryParameter("date", today)
                .appendQueryParameter("id", habit.optString("id"))
                .appendQueryParameter("done", String.valueOf(!isDone))
                .build();
            row.setOnClickPendingIntent(R.id.habit_row, tap(context, ACTION_HABIT, data));
            views.addView(R.id.widget_habits, row);
        }
    }

    private static List<JSONObject> openFirst(List<JSONObject> habits, String doneKey) {
        List<JSONObject> sorted = new ArrayList<>(habits);
        sorted.sort((a, b) -> Boolean.compare(a.optBoolean(doneKey), b.optBoolean(doneKey)));
        return sorted;
    }

    private static int rowsThatFit(Context context, AppWidgetManager manager, int widgetId) {
        Bundle options = manager.getAppWidgetOptions(widgetId);
        boolean portrait = context.getResources().getConfiguration().orientation != Configuration.ORIENTATION_LANDSCAPE;
        // Launchers report the portrait height as the "max" one
        int height = options.getInt(portrait ? AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        if (height == 0) return 3; // not measured yet
        return Math.max(1, Math.min(MAX_ROWS, (height - FRAME_HEIGHT) / ROW_HEIGHT));
    }

    /** The data makes each row's intent distinct; extras alone would not. */
    private static PendingIntent tap(Context context, String action, Uri data) {
        Intent intent = new Intent(context, TodayWidget.class).setAction(action).setData(data);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent openApp(Context context) {
        Intent intent = new Intent(context, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
