package com.lifetracker.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.telecom.TelecomManager;
import java.text.SimpleDateFormat;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Passes the phone's notifications and calls on to the watch. Android starts this only
 * after the user has allowed it in the phone's settings. Nothing is saved or sent
 * anywhere but to the watch; only the names of the apps are remembered, for the list
 * where each can be switched off.
 */
public class WatchNotices extends NotificationListenerService {

    private static final int ADD = 0;
    private static final int REMOVE = 2;
    private static final int CALL = 1;
    private static final int OTHER = 100;
    private static final int MOST_KEPT = 40;
    private static final long CALL_LOOK = 500;
    private static final long CALL_GONE = 1500;
    private static final long CALL_MOST = 120_000;
    private static final Map<String, Integer> KINDS = new HashMap<>();

    static {
        // The watch has its own picture for these
        String[][] known = {
            { "com.whatsapp", "110" }, { "com.whatsapp.w4b", "110" }, { "com.instagram.android", "111" }, { "com.facebook.katana", "103" },
            { "com.twitter.android", "104" }, { "com.facebook.orca", "105" }, { "com.google.android.gm", "107" }, { "com.snapchat.android", "109" },
            { "com.linkedin.android", "112" }, { "jp.naver.line.android", "113" }, { "com.skype.raider", "114" }, { "org.telegram.messenger", "120" },
            { "com.google.android.youtube", "131" }, { "com.microsoft.office.outlook", "132" }, { "in.amazon.mShop.android.shopping", "133" },
            { "com.discord", "134" }, { "com.google.android.apps.maps", "136" }, { "com.reddit.frontpage", "138" }, { "com.ubercab", "148" },
            { "com.truecaller", "152" }, { "in.startup.hotstar", "153" }, { "com.phonepe.app", "154" }, { "com.application.zomato", "155" },
            { "net.one97.paytm", "160" }, { "in.swiggy.android", "161" }, { "com.google.android.calendar", "162" }, { "com.flipkart.android", "165" },
            { "com.netflix.mediaclient", "166" }, { "com.google.android.apps.nbu.paisa.user", "168" }, { "com.olacabs.customer", "169" },
            { "com.google.android.apps.messaging", "13" }, { "com.samsung.android.messaging", "13" }, { "com.android.mms", "13" }
        };
        for (String[] one : known) KINDS.put(one[0], Integer.parseInt(one[1]));
    }

    private static WatchNotices running;
    private static int lastId = (int) (System.currentTimeMillis() / 1000 % 100_000);

    /** What is on the watch now, by Android's name for it. */
    private final Map<String, Integer> shown = new LinkedHashMap<>();
    private final Map<String, String> texts = new HashMap<>();

    /** The notifications of the call that rings now. The phone and Truecaller can each have one. */
    private final Map<String, StatusBarNotification> calls = new LinkedHashMap<>();
    /** What came in meanwhile: on the watch it would cover the call. */
    private final List<Runnable> held = new ArrayList<>();
    private final Runnable look = this::lookAtCall;
    private int callId; // 0 while nothing rings
    private long callSince;
    private long goneSince;
    private boolean talkedBefore; // a second call, during another one

    /** The last calls without names or numbers, for the user to send us when one goes wrong. */
    private static final ArrayDeque<String> callNotes = new ArrayDeque<>();

    static String callNotes() {
        return String.join("\n", callNotes);
    }

    private void note(String what) {
        callNotes.add(new SimpleDateFormat("HH:mm:ss.SSS", Locale.US).format(new Date()) + " " + what + ", sound " + sound());
        if (callNotes.size() > 40) callNotes.poll();
    }

    /** The lite edition of the app comes without this service. */
    static boolean included(Context context) {
        try {
            context.getPackageManager().getServiceInfo(new ComponentName(context, WatchNotices.class), 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    static boolean allowed(Context context) {
        String all = Settings.Secure.getString(context.getContentResolver(), "enabled_notification_listeners");
        return all != null && all.contains(new ComponentName(context, WatchNotices.class).flattenToString());
    }

    @Override
    public void onListenerConnected() {
        running = this;
        WatchLink.get(this).resume(false);
    }

    @Override
    public void onListenerDisconnected() {
        if (callId != 0) callOver("no access");
        running = null;
    }

    @Override
    public void onNotificationPosted(StatusBarNotification one) {
        WatchLink link = WatchLink.get(this);
        SharedPreferences saved = link.saved();
        Notification notice = one.getNotification();
        Bundle extras = notice.extras;
        String title = text(extras, Notification.EXTRA_TITLE);

        if (Notification.CATEGORY_CALL.equals(notice.category)) {
            if (!saved.getBoolean("callerNames", false)) return;
            int type = extras.getInt("android.callType", 0); // 1 rings, 2 is being talked on
            note(one.getPackageName() + " type " + type + (notice.fullScreenIntent != null ? " full" : "") + (one.isOngoing() ? " ongoing" : ""));
            if (type == 2) {
                if (calls.containsKey(one.getKey())) callOver("answered");
                return;
            }
            // While it rings, phones change its notification to one that no longer looks like a new call
            if (!calls.containsKey(one.getKey()) && type != 1 && notice.fullScreenIntent == null) return;
            calls.put(one.getKey(), one); // its buttons can change
            goneSince = 0;
            if (callId == 0) callStarts(link, title, text(extras, Notification.EXTRA_TEXT), one.getPostTime());
            return;
        }

        if (!saved.getBoolean("notices", false) || one.isOngoing() || (notice.flags & Notification.FLAG_GROUP_SUMMARY) != 0
            || Notification.CATEGORY_TRANSPORT.equals(notice.category) || Notification.CATEGORY_PROGRESS.equals(notice.category)
            || Notification.CATEGORY_SERVICE.equals(notice.category)) return;
        String big = text(extras, Notification.EXTRA_BIG_TEXT);
        String body = big.isEmpty() ? text(extras, Notification.EXTRA_TEXT) : big;
        if (title.isEmpty() && body.isEmpty()) return;
        remember(saved, one.getPackageName());
        if (saved.getStringSet("muted", Collections.emptySet()).contains(one.getPackageName())) return;
        // Apps often post the same thing again, such as with a new time
        if ((title + "\n" + body).equals(texts.put(one.getKey(), title + "\n" + body))) return;
        Runnable show = () -> show(link, one.getKey(), kind(one), title.isEmpty() ? appName(one.getPackageName()) : title, body, one.getPostTime());
        if (callId == 0) show.run();
        else if (held.size() < MOST_KEPT) held.add(show);
    }

    @Override
    public void onNotificationRemoved(StatusBarNotification one) {
        texts.remove(one.getKey());
        if (calls.remove(one.getKey()) != null) note(one.getPackageName() + " removed"); // lookAtCall() decides what that means
    }

    // ── A call ──────────────────────────────────────────────────────────

    private int sound() {
        return getSystemService(AudioManager.class).getMode();
    }

    private boolean talking() {
        int now = sound();
        return now == AudioManager.MODE_IN_CALL || now == AudioManager.MODE_IN_COMMUNICATION;
    }

    private void callStarts(WatchLink link, String name, String text, long time) {
        callId = ++lastId;
        callSince = SystemClock.elapsedRealtime();
        talkedBefore = talking();
        note("starts, watch " + (link.ready() ? "connected" : "away"));
        send(link, callId, ADD, CALL, name, text, time);
        link.main.postDelayed(look, CALL_LOOK);
    }

    /** Over when someone talks, or when its notification stays away and the phone no longer rings. */
    private void lookAtCall() {
        if (callId == 0) return;
        long now = SystemClock.elapsedRealtime();
        if (!calls.isEmpty() || sound() == AudioManager.MODE_RINGTONE) goneSince = 0;
        else if (goneSince == 0) goneSince = now;
        if (!talkedBefore && talking()) callOver("talking");
        else if (goneSince != 0 && now - goneSince >= CALL_GONE) callOver("gone");
        else if (now - callSince > CALL_MOST) callOver("too long");
        else WatchLink.get(this).main.postDelayed(look, CALL_LOOK);
    }

    private void callOver(String why) {
        WatchLink link = WatchLink.get(this);
        link.main.removeCallbacks(look);
        note("over: " + why);
        int id = callId;
        callId = 0;
        goneSince = 0;
        calls.clear();
        send(link, id, REMOVE, CALL, "", "", System.currentTimeMillis());
        for (Runnable one : held) one.run();
        held.clear();
    }

    private void show(WatchLink link, String key, int kind, String title, String body, long time) {
        if (!link.ready()) return; // old news by the time it is back
        int id = ++lastId;
        shown.remove(key);
        shown.put(key, id);
        if (shown.size() > MOST_KEPT) shown.remove(shown.keySet().iterator().next());
        if (texts.size() > MOST_KEPT * 4) texts.clear();
        send(link, id, ADD, kind, title, body, time);
    }

    private static void send(WatchLink link, int id, int what, int kind, String title, String body, long time) {
        if (!link.ready()) return;
        link.send(WatchLink.NOTICE, new WatchWire.Fields().put(1, id).put(2, what).put(3, kind).put(4, title, 96).put(5, body, 382)
            .put(6, new SimpleDateFormat("yyyyMMdd'T'HHmmss", Locale.US).format(new Date(time)), 16).done(), null);
    }

    private static String text(Bundle extras, String name) {
        CharSequence found = extras.getCharSequence(name);
        return found == null ? "" : found.toString().trim();
    }

    private static int kind(StatusBarNotification one) {
        Integer known = KINDS.get(one.getPackageName());
        if (known != null) return known;
        String category = one.getNotification().category;
        if (Notification.CATEGORY_MISSED_CALL.equals(category)) return 2;
        if (Notification.CATEGORY_EMAIL.equals(category)) return 6;
        if (Notification.CATEGORY_EVENT.equals(category) || Notification.CATEGORY_REMINDER.equals(category)) return 5;
        return OTHER;
    }

    private String appName(String id) {
        try {
            PackageManager apps = getPackageManager();
            return apps.getApplicationLabel(apps.getApplicationInfo(id, 0)).toString();
        } catch (PackageManager.NameNotFoundException hidden) {
            return id;
        }
    }

    private void remember(SharedPreferences saved, String id) {
        Set<String> seen = saved.getStringSet("seen", Collections.emptySet());
        for (String one : seen) if (one.startsWith(id + "\n")) return;
        Set<String> more = new HashSet<>(seen);
        more.add(id + "\n" + appName(id));
        saved.edit().putStringSet("seen", more).apply();
    }

    // ── From the watch ──────────────────────────────────────────────────

    /** Takes or ends the call: with the buttons of its notification, otherwise through Android itself. */
    @SuppressLint("MissingPermission") // checked below
    static void call(Context context, boolean take) {
        if (running != null) running.note(take ? "watch takes it" : "watch ends it");
        List<StatusBarNotification> all = running == null ? Collections.emptyList() : new ArrayList<>(running.calls.values());
        for (StatusBarNotification call : all) {
            Bundle extras = call.getNotification().extras;
            PendingIntent button = take ? extras.getParcelable("android.answerIntent") : extras.getParcelable("android.declineIntent");
            if (press(button)) return;
        }
        if (context.checkSelfPermission(Manifest.permission.ANSWER_PHONE_CALLS) != PackageManager.PERMISSION_GRANTED) return;
        TelecomManager telecom = context.getSystemService(TelecomManager.class);
        if (take) telecom.acceptRingingCall();
        else if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) telecom.endCall();
    }

    private static boolean press(PendingIntent button) {
        if (button == null) return false;
        try {
            button.send();
            return true;
        } catch (PendingIntent.CanceledException gone) {
            return false;
        }
    }

    /** A quick reply, sent the way a reply in the notification itself is. Calls are turned down instead. */
    static void reply(int id, String text) {
        if (running == null) return;
        if (running.callId != 0 && running.callId == id) {
            call(running, false);
            return;
        }
        String key = null;
        for (Map.Entry<String, Integer> one : running.shown.entrySet()) if (one.getValue() == id) key = one.getKey();
        if (key == null) return;
        StatusBarNotification[] found = running.getActiveNotifications(new String[] { key });
        if (text.isEmpty() || found == null || found.length == 0 || found[0].getNotification().actions == null) return;
        for (Notification.Action action : found[0].getNotification().actions) {
            RemoteInput[] inputs = action.getRemoteInputs();
            if (inputs == null || inputs.length == 0 || !inputs[0].getAllowFreeFormInput()) continue;
            Bundle answer = new Bundle();
            answer.putCharSequence(inputs[0].getResultKey(), text);
            Intent filled = new Intent();
            RemoteInput.addResultsToIntent(inputs, filled, answer);
            try {
                action.actionIntent.send(running, 0, filled);
            } catch (PendingIntent.CanceledException gone) {
                // The message was read or deleted in the meantime
            }
            return;
        }
    }
}
