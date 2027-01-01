package com.lifetracker.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.widget.RemoteViews;
import java.util.Calendar;
import org.json.JSONObject;

/** What the home screen widgets share: when they redraw, their size, their taps. */
abstract class LnWidget extends AppWidgetProvider {

    private static final String ACTION_TAP = "com.lifetracker.app.widget.TAP";
    private static final String ACTION_REFRESH = "com.lifetracker.app.widget.REFRESH";
    private static final Handler LATER = new Handler(Looper.getMainLooper());

    /**
     * Android gives a widget its first size by its class, so each has three:
     * small, medium and large. What it shows depends only on its size now.
     */
    private static final LnWidget[] ALL = {
        new TodayWidget(), new TodayWidget.Small(), new TodayWidget.Large(),
        new HabitsWidget(), new HabitsWidget.Small(), new HabitsWidget.Large(),
        new GymWidget(), new GymWidget.Small(), new GymWidget.Large(),
        new WaterWidget(), new WaterWidget.Small(), new WaterWidget.Large(),
        new TasksWidget(), new TasksWidget.Small(), new TasksWidget.Large(),
        new StreakWidget(), new StreakWidget.Small(), new StreakWidget.Large(),
        new WeekWidget(), new WeekWidget.Small(), new WeekWidget.Large(),
        new CountdownWidget(), new CountdownWidget.Small(), new CountdownWidget.Large(),
        new StudyWidget(), new StudyWidget.Small(), new StudyWidget.Large(),
        new FocusWidget(), new FocusWidget.Small(), new FocusWidget.Large(),
        new StudyGoalWidget(), new StudyGoalWidget.Small(), new StudyGoalWidget.Large(),
        new StudySubjectsWidget(), new StudySubjectsWidget.Small(), new StudySubjectsWidget.Large(),
        new StudyMonthWidget(), new StudyMonthWidget.Small(), new StudyMonthWidget.Large(),
        new MistakesWidget(), new MistakesWidget.Small(), new MistakesWidget.Large(),
        new DotsWidget.Life(), new DotsWidget.LifeSmall(), new DotsWidget.LifeLarge(),
        new DotsWidget.Year(), new DotsWidget.YearSmall(), new DotsWidget.YearLarge(),
        new DotsWidget.Goal(), new DotsWidget.GoalSmall(), new DotsWidget.GoalLarge(),
    };

    /** Below this in dp a widget shows only its main thing. */
    static final int SMALL = 230;

    /**
     * @param data from WidgetStore.load; null when signed out
     * @param width in dp, like height
     */
    abstract RemoteViews build(Context context, JSONObject data, String today, int width, int height);

    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        boolean any = false;
        for (LnWidget widget : ALL) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, widget.getClass()));
            any |= ids.length > 0;
            widget.draw(context, manager, ids);
        }
        if (any) planRefreshes(context);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        draw(context, manager, ids);
        planRefreshes(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        draw(context, manager, id);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (ACTION_TAP.equals(action)) {
            Uri tap = intent.getData();
            if (tap != null && "study".equals(tap.getAuthority())) {
                if (WidgetStore.addStudyTap(context, tap.getQueryParameter("do"))) StudyNotice.cancel(context);
                refreshAll(context);
                return;
            }
            String date = tap == null ? null : tap.getQueryParameter("date");
            // Drawn before midnight and tapped after: show the new day, count nothing
            if (WidgetStore.today().equals(date)) {
                WidgetStore.addTap(context, date, tap.getAuthority(), tap.getQueryParameter("id"), tap.getBooleanQueryParameter("done", true), tap.getBooleanQueryParameter("missed", false));
                SheetSyncJob.runSoon(context);
            }
            refreshAll(context);
            refreshLater(context.getApplicationContext());
        } else if (ACTION_REFRESH.equals(action)) {
            StudyNotice.showIfOver(context);
            refreshAll(context);
        } else {
            super.onReceive(context, intent);
        }
    }

    private void draw(Context context, AppWidgetManager manager, int... ids) {
        if (ids.length == 0) return;
        JSONObject data = WidgetStore.load(context);
        String today = WidgetStore.today();
        for (int id : ids) {
            Bundle size = manager.getAppWidgetOptions(id);
            if (data != null && data.optBoolean("locked") && !isFree()) {
                manager.updateAppWidget(id, message(context, R.string.widget_pro));
                continue;
            }
            // One for each way of holding the device; turning it doesn't ask for a redraw
            RemoteViews landscape = build(context, data, today,
                dp(size, AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 250), dp(size, AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 180));
            RemoteViews portrait = build(context, data, today,
                dp(size, AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250), dp(size, AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 180));
            manager.updateAppWidget(id, new RemoteViews(landscape, portrait));
        }
    }

    private static int dp(Bundle size, String key, int unknown) {
        int value = size.getInt(key);
        return value > 0 ? value : unknown;
    }

    /**
     * Shows the next rows once the ones on show have been left alone for a
     * moment (TodayWidget.page). If Android ends the process first, the next tap does it.
     */
    private static void refreshLater(Context context) {
        LATER.removeCallbacksAndMessages(null);
        LATER.postDelayed(() -> refreshAll(context), TodayWidget.TURN_AFTER_MS + 100);
    }

    /** At midnight, and when the study timer runs out. */
    private static void planRefreshes(Context context) {
        Calendar midnight = Calendar.getInstance();
        midnight.add(Calendar.DAY_OF_MONTH, 1);
        midnight.set(Calendar.HOUR_OF_DAY, 0);
        midnight.set(Calendar.MINUTE, 0);
        midnight.set(Calendar.SECOND, 5);
        refreshAt(context, 0, midnight.getTimeInMillis());
        long studyEnds = WidgetStore.studyEnds(context);
        if (studyEnds > System.currentTimeMillis()) refreshAt(context, 1, studyEnds + 200);
    }

    /** The end of the timer on time if the phone allows it; at midnight some minutes late is fine. */
    private static void refreshAt(Context context, int request, long time) {
        Intent intent = new Intent(context, TodayWidget.class).setAction(ACTION_REFRESH);
        PendingIntent refresh = PendingIntent.getBroadcast(context, request, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        if (request == 1 && canBeExact(context)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, refresh);
        else if (request == 1) alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, refresh);
        else alarms.set(AlarmManager.RTC, time, refresh);
    }

    /** Needs "Alarms & reminders" to be allowed on Android 12 and later. */
    static boolean canBeExact(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        return alarms != null && (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms());
    }

    /** @param what focus, break, resume or stop */
    static PendingIntent tapStudy(Context context, String what) {
        Intent intent = new Intent(context, TodayWidget.class).setAction(ACTION_TAP).setData(Uri.parse("lnbook://study?do=" + what));
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent tap(Context context, String date, String kind, String id, boolean done) {
        return tap(context, date, kind, id, done, false);
    }

    /** The data makes each intent distinct; extras alone would not. */
    static PendingIntent tap(Context context, String date, String kind, String id, boolean done, boolean missed) {
        Uri.Builder data = new Uri.Builder().scheme("lnbook").authority(kind)
            .appendQueryParameter("date", date)
            .appendQueryParameter("done", String.valueOf(done))
            .appendQueryParameter("missed", String.valueOf(missed));
        if (id != null) data.appendQueryParameter("id", id);
        Intent intent = new Intent(context, TodayWidget.class).setAction(ACTION_TAP).setData(data.build());
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent openApp(Context context) {
        Intent intent = new Intent(context, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Opens the app on one of its pages; PhonePlugin.java passes "path" on. */
    static PendingIntent openPage(Context context, String path) {
        Intent intent = new Intent(context, MainActivity.class).setAction(Intent.ACTION_VIEW + path).putExtra("path", path);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Also in src/lib/plans.js. The others need Pro. */
    private boolean isFree() {
        return this instanceof TodayWidget || this instanceof WaterWidget;
    }

    static RemoteViews signedOut(Context context) {
        return message(context, R.string.widget_open_app);
    }

    private static RemoteViews message(Context context, int text) {
        return message(context, text, openApp(context));
    }

    static RemoteViews message(Context context, int text, PendingIntent opens) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_signed_out);
        views.setTextViewText(R.id.widget_message, context.getString(text));
        views.setOnClickPendingIntent(android.R.id.background, opens);
        return views;
    }
}
