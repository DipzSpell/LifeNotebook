package com.lifetracker.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import com.capacitorjs.plugins.localnotifications.NotificationStorage;
import com.capacitorjs.plugins.localnotifications.TimedNotificationPublisher;
import org.json.JSONObject;

/**
 * "Study time is up", for a timer started on a widget. The app plans the notification
 * of its own timers itself (studyReminder in src/lib/study.js); one that was stopped
 * or replaced on a widget is taken back here.
 */
final class StudyNotice {

    private static final String CHANNEL = "reminders"; // as in src/lib/notifications.js
    private static final int ID = 7201;
    private static final long TOO_LATE = 30 * 60_000L;

    private StudyNotice() {}

    static void showIfOver(Context context) {
        JSONObject data = WidgetStore.load(context);
        JSONObject study = data == null ? null : data.optJSONObject("study");
        JSONObject over = study == null ? null : StudyData.over(study);
        if (over == null || !over.optBoolean("tapped") || !study.optBoolean("alert")) return;
        long ends = over.optLong("ends");
        if (System.currentTimeMillis() - ends > TOO_LATE || !isAllowed(context) || !WidgetStore.firstNotice(context, ends)) return;

        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, context.getString(R.string.notice_channel), NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription(context.getString(R.string.notice_channel_about));
            manager.createNotificationChannel(channel);
        }
        boolean focus = over.optBoolean("focus");
        String button = focus
            ? context.getString(R.string.widget_focus_break_for, StudyWidget.text(context, study.optInt("rest")))
            : context.getString(R.string.widget_focus_start);
        Notification notice = new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_notify)
            .setContentTitle(context.getString(focus ? R.string.notice_study_over : R.string.notice_break_over))
            .setContentText(focus
                ? context.getString(R.string.notice_study_done, StudyWidget.text(context, over.optInt("minutes")), over.optString("name"))
                : context.getString(R.string.notice_next))
            .setContentIntent(LnWidget.openPage(context, "/study"))
            .addAction(new Notification.Action.Builder(null, button, LnWidget.tapStudy(context, focus ? "break" : "focus")).build())
            .setAutoCancel(true)
            .build();
        manager.notify(ID, notice);
    }

    /** A button was pressed: what was planned or shown for the timer before it no longer holds. */
    static void cancel(Context context) {
        context.getSystemService(NotificationManager.class).cancel(ID);
        int planned = WidgetStore.studyNotice(context);
        if (planned == 0) return;
        // The alarm that LocalNotificationManager.kt sets, and its note to set it again after a restart
        PendingIntent alarm = PendingIntent.getBroadcast(context, planned, new Intent(context, TimedNotificationPublisher.class),
            PendingIntent.FLAG_NO_CREATE | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0));
        if (alarm != null) {
            context.getSystemService(AlarmManager.class).cancel(alarm);
            alarm.cancel();
        }
        new NotificationStorage(context).deleteNotification(String.valueOf(planned));
        context.getSystemService(NotificationManager.class).cancel(planned);
    }

    private static boolean isAllowed(Context context) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
            || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }
}
