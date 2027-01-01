package com.lifetracker.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;
import com.getcapacitor.JSObject;

/** Keeps the watch connected while the app is closed. Android wants a notification for that. */
public class WatchService extends Service {

    static final String QUIET = "quiet";
    private static final String CHANNEL = "watch";
    private static final int ID = 7301;
    private static boolean running;

    /** Starts, stops or rewrites it, whatever fits the connection now. */
    static void update(Context context) {
        WatchLink link = WatchLink.get(context);
        boolean wanted = link.stays() && link.address() != null && link.saved().getBoolean("known", false) && link.allowed();
        if (!wanted) {
            if (running) context.stopService(new Intent(context, WatchService.class));
        } else if (running) {
            context.getSystemService(NotificationManager.class).notify(ID, notice(context));
        } else {
            try {
                context.startForegroundService(new Intent(context, WatchService.class));
            } catch (IllegalStateException | SecurityException notNow) {
                Log.i("WatchService", "Android allows it only once the app is open", notNow);
            }
        }
    }

    private static Notification notice(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        NotificationChannel channel = new NotificationChannel(CHANNEL, context.getString(R.string.watch_channel), NotificationManager.IMPORTANCE_LOW);
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
        JSObject now = WatchLink.get(context).status();
        boolean connected = "connected".equals(now.optString("state"));
        String text = !connected ? context.getString(R.string.watch_away)
            : now.has("battery") ? context.getString(R.string.watch_near_battery, now.optInt("battery")) : context.getString(R.string.watch_near);
        return new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_notify)
            .setContentTitle(now.optString("name"))
            .setContentText(text)
            .setContentIntent(LnWidget.openPage(context, "/watch"))
            .setOngoing(true)
            .setShowWhen(false)
            .build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        WatchLink link = WatchLink.get(this);
        if (intent != null && QUIET.equals(intent.getAction())) {
            link.phone().quiet();
            if (!running) stopSelf();
            return running ? START_STICKY : START_NOT_STICKY;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(ID, notice(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
            else startForeground(ID, notice(this));
        } catch (RuntimeException notNow) { // the Bluetooth permission is gone, or Android says it is a bad moment
            Log.w("WatchService", "Could not stay", notNow);
            stopSelf();
            return START_NOT_STICKY;
        }
        running = true;
        link.resume(false);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    /** After a restart of the phone or an update of the app. */
    public static class Starter extends BroadcastReceiver {
        @Override
        public void onReceive(Context context, Intent intent) {
            String action = intent.getAction();
            if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) update(context);
        }
    }
}
