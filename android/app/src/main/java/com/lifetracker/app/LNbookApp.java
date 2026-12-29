package com.lifetracker.app;

import android.app.Application;
import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

/** Remembers why the app died, also when only a widget was running. src/lib/crash.js sends it next time. */
public class LNbookApp extends Application {

    private static final int MAX_LENGTH = 6000;

    static SharedPreferences crashes(Context context) {
        return context.getSharedPreferences("last_crash", MODE_PRIVATE);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        Thread.UncaughtExceptionHandler android = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, problem) -> {
            try {
                String text = Log.getStackTraceString(problem);
                if (text.isEmpty()) text = problem.toString(); // Android leaves out "no internet" errors
                // commit, not apply: the app is gone a moment later
                crashes(this).edit()
                    .putString("text", text.substring(0, Math.min(text.length(), MAX_LENGTH)))
                    .putString("version", getPackageManager().getPackageInfo(getPackageName(), 0).versionName)
                    .commit();
            } catch (Throwable ignored) {
                // Android's own handling below matters more
            }
            if (android != null) android.uncaughtException(thread, problem);
        });
    }
}
