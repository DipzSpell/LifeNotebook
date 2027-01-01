package com.lifetracker.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.app.WallpaperManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Point;
import android.hardware.display.DisplayManager;
import android.util.Log;
import android.view.Display;
import java.io.IOException;
import java.util.Calendar;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * A life, year or goal calendar as the wallpaper of the lock screen, drawn again every night.
 * The home screen keeps its own. It stops as soon as the user chooses another one there.
 */
public class LockWallpaper extends BroadcastReceiver {

    private static final String TAG = "LockWallpaper";
    private static final String FILE = "lock_wallpaper";
    /** life, year or goal; missing when off. */
    private static final String KIND = "kind";
    /** Whose calendar it is. */
    private static final String UID = "uid";
    /** What the picture shows, so that the same one isn't set again; empty while there is none. */
    private static final String SHOWN = "shown";
    /** Android's number of the lock screen's wallpaper after the last change made here. */
    private static final String NUMBER = "number";

    /** One after the other, and not on the main thread: setting a wallpaper takes a while. */
    private static final ExecutorService WORK = Executors.newSingleThreadExecutor();

    /** At midnight, and after what makes Android forget that alarm or changes the day. */
    @Override
    public void onReceive(Context context, Intent intent) {
        if (!prefs(context).contains(KIND)) return;
        PendingResult result = goAsync();
        WORK.execute(() -> {
            try {
                refresh(context);
            } finally {
                result.finish();
            }
        });
    }

    static void refreshSoon(Context context) {
        if (prefs(context).contains(KIND)) WORK.execute(() -> refresh(context));
    }

    /** Runs with the calendar on the lock screen ("" for none), once `kind` (null for no change) is worked in. */
    interface Answer {
        void give(String kind);
    }

    static void choose(Context context, String kind, Answer answer) {
        WORK.execute(() -> {
            if (kind != null && kind.isEmpty()) {
                if (isOurs(context)) remove(context);
                stop(context);
            } else if (kind != null) {
                prefs(context).edit().clear().putString(KIND, kind).putString(UID, WidgetStore.uid(context)).putInt(NUMBER, number(context)).commit();
                refresh(context);
                // Nothing came of it
                if (prefs(context).getString(SHOWN, "").isEmpty()) stop(context);
            } else if (prefs(context).contains(KIND) && !isOurs(context)) {
                stop(context);
            }
            answer.give(prefs(context).getString(KIND, ""));
        });
    }

    static boolean isSupported(Context context) {
        WallpaperManager wallpapers = WallpaperManager.getInstance(context);
        return wallpapers.isWallpaperSupported() && wallpapers.isSetWallpaperAllowed();
    }

    private static void refresh(Context context) {
        SharedPreferences prefs = prefs(context);
        String kind = prefs.getString(KIND, "");
        if (kind.isEmpty()) return;
        if (!isOurs(context)) {
            stop(context);
            return;
        }
        planNext(context);

        JSONObject data = WidgetStore.load(context);
        boolean allowed = data != null && !data.optBoolean("locked") && data.optString("uid").equals(prefs.getString(UID, ""));
        String today = WidgetStore.today();
        DotsWidget.Dots dots = allowed ? calendar(kind).dots(context, data, today) : null;
        if (dots == null) { // signed out, or no goal left
            if (!prefs.getString(SHOWN, "").isEmpty()) remove(context);
            return;
        }
        int colour = DotsWidget.colour(data);
        Point screen = screen(context);
        String shows = kind + "|" + dots.title + "|" + dots.left + "|" + dots.now + "/" + dots.total + "|" + colour + "|" + screen.x + "x" + screen.y;
        if (shows.equals(prefs.getString(SHOWN, ""))) return;
        try {
            Bitmap picture = draw(context, dots, colour, screen);
            WallpaperManager.getInstance(context).setBitmap(picture, null, false, WallpaperManager.FLAG_LOCK);
            picture.recycle();
            prefs.edit().putString(SHOWN, shows).putInt(NUMBER, number(context)).commit();
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "Not set", e);
        }
    }

    private static DotsWidget calendar(String kind) {
        return "life".equals(kind) ? new DotsWidget.Life() : "year".equals(kind) ? new DotsWidget.Year() : new DotsWidget.Goal();
    }

    /** Below the clock and above the buttons. */
    private static Bitmap draw(Context context, DotsWidget.Dots dots, int colour, Point screen) {
        // Of a square only the middle is seen; see screen()
        boolean square = screen.x == screen.y;
        Point size = size(context);
        float height = square ? Math.min(size.x, size.y) : screen.y;
        float above = (screen.y - height) / 2;
        float wide = square ? height : screen.x;
        float dp = context.getResources().getDisplayMetrics().density;

        Bitmap picture = Bitmap.createBitmap(screen.x, screen.y, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(picture);
        canvas.drawColor(Color.BLACK);
        canvas.scale(dp, dp);
        float left = (screen.x - wide * 0.82f) / 2;
        DotsWidget.paint(context, canvas, new Paint(Paint.ANTI_ALIAS_FLAG), dots, colour, Color.BLACK,
            left / dp, (above + height * 0.33f) / dp, (screen.x - left) / dp, (above + height * (square ? 0.83f : 0.86f)) / dp, dots.named);
        return picture;
    }

    /**
     * The size to draw. A phone's lock screen is upright. A tablet's turns: lying down it gets a square, which
     * also fills it upright; upright its own size, as Android may show only the left of a wider picture.
     */
    private static Point screen(Context context) {
        Point size = size(context);
        int small = Math.min(size.x, size.y);
        int large = Math.max(size.x, size.y);
        boolean tablet = small / context.getResources().getDisplayMetrics().density >= 600;
        return tablet && size.x > size.y ? new Point(large, large) : new Point(small, large);
    }

    private static Point size(Context context) {
        Point size = new Point();
        context.getSystemService(DisplayManager.class).getDisplay(Display.DEFAULT_DISPLAY).getRealSize(size);
        return size;
    }

    /** Android then shows the home screen's wallpaper there. The one from before can't be brought back. */
    private static void remove(Context context) {
        try {
            WallpaperManager.getInstance(context).clear(WallpaperManager.FLAG_LOCK);
            prefs(context).edit().putString(SHOWN, "").putInt(NUMBER, number(context)).commit();
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "Not removed", e);
        }
    }

    private static void stop(Context context) {
        prefs(context).edit().clear().commit();
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms != null) alarms.cancel(midnight(context));
    }

    /** False once the user has chosen another wallpaper for the lock screen. */
    private static boolean isOurs(Context context) {
        return prefs(context).getInt(NUMBER, -1) == number(context);
    }

    private static int number(Context context) {
        return WallpaperManager.getInstance(context).getWallpaperId(WallpaperManager.FLAG_LOCK);
    }

    private static void planNext(Context context) {
        Calendar next = Calendar.getInstance();
        next.add(Calendar.DAY_OF_MONTH, 1);
        next.set(Calendar.HOUR_OF_DAY, 0);
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 10);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms != null) alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), midnight(context));
    }

    private static PendingIntent midnight(Context context) {
        return PendingIntent.getBroadcast(context, 0, new Intent(context, LockWallpaper.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }
}
