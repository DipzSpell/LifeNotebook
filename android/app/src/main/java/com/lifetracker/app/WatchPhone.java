package com.lifetracker.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import android.view.KeyEvent;
import com.getcapacitor.JSObject;
import java.util.List;

/** What the watch asks of the phone: ring, play music, take or end a call, send a quick reply. */
final class WatchPhone {

    private static final String CHANNEL = "find-phone";
    private static final int ID = 7302;
    private static final long RING_TIME = 60_000;
    private static final int[] KEYS = { KeyEvent.KEYCODE_MEDIA_PLAY, KeyEvent.KEYCODE_MEDIA_PAUSE, KeyEvent.KEYCODE_MEDIA_PREVIOUS, KeyEvent.KEYCODE_MEDIA_NEXT };

    private final WatchLink link;
    private final Runnable ringEnd = this::quiet;
    private final Runnable song = this::tellSong;
    private MediaPlayer ring;

    WatchPhone(WatchLink link) {
        this.link = link;
    }

    void asked(int id, byte[] fields) {
        if (id == 2001) ops((int) WatchWire.number(fields, 1));
        else if (id == 2002) tellSong();
        else if (id == 2004) music((int) WatchWire.number(fields, 1));
        else if (id == 2005) WatchNotices.reply((int) WatchWire.number(fields, 1), WatchWire.text(fields, 2));
        else if (id == 2007 || id == 2009) { // live numbers, and the result of a measurement
            JSObject numbers = new JSObject();
            for (int field = 1; field <= 8; field++) numbers.put(String.valueOf(field), WatchWire.number(fields, field));
            link.tell(id == 2007 ? "live" : "measured", numbers);
        }
    }

    private void ops(int what) {
        switch (what) {
            case 0: ring(); break;
            case 1: quiet(); break;
            case 2: case 3: case 4: // the camera, which LNbook hasn't got: 2 is "failed"
                link.reply(2001, new WatchWire.Fields().put(1, what).put(2, 2).done());
                break;
            case 5: link.tell("weather", new JSObject()); break;
            case 8: link.tell("synced", new JSObject()); break;
            case 12: link.pairForCalls((id, fields) -> {}); break;
            case 16: WatchNotices.call(link.context, true); break;
            case 17: WatchNotices.call(link.context, false); break;
            case 18: case 19: case 20: case 21: link.tell("changed", new JSObject()); break; // a switch on the watch itself
            default: break;
        }
    }

    void linkClosed() {
        link.main.removeCallbacks(song);
        quiet(); // it can't be stopped from the watch any more
    }

    // ── Find my phone ───────────────────────────────────────────────────

    private void ring() {
        quiet();
        try {
            ring = new MediaPlayer();
            // As an alarm, so that it can be heard on silent
            ring.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            ring.setDataSource(link.context, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE));
            ring.setLooping(true);
            ring.prepare();
            ring.start();
        } catch (Exception problem) {
            Log.w("WatchPhone", "No sound to ring with", problem);
        }
        Vibrator vibrator = link.context.getSystemService(Vibrator.class);
        if (vibrator != null) vibrator.vibrate(VibrationEffect.createWaveform(new long[] { 0, 600, 400 }, 0));
        link.main.postDelayed(ringEnd, RING_TIME);

        NotificationManager manager = link.context.getSystemService(NotificationManager.class);
        NotificationChannel channel = new NotificationChannel(CHANNEL, link.context.getString(R.string.watch_find_channel), NotificationManager.IMPORTANCE_HIGH);
        channel.setSound(null, null);
        manager.createNotificationChannel(channel);
        PendingIntent stop = PendingIntent.getService(link.context, 0,
            new Intent(link.context, WatchService.class).setAction(WatchService.QUIET), PendingIntent.FLAG_IMMUTABLE);
        manager.notify(ID, new Notification.Builder(link.context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_notify)
            .setContentTitle(link.context.getString(R.string.watch_find_title))
            .setContentText(link.context.getString(R.string.watch_find_text))
            .setContentIntent(stop)
            .setDeleteIntent(stop)
            .addAction(new Notification.Action.Builder(null, link.context.getString(R.string.watch_find_stop), stop).build())
            .build());
    }

    void quiet() {
        link.main.removeCallbacks(ringEnd);
        if (ring == null) return;
        ring.release();
        ring = null;
        Vibrator vibrator = link.context.getSystemService(Vibrator.class);
        if (vibrator != null) vibrator.cancel();
        link.context.getSystemService(NotificationManager.class).cancel(ID);
    }

    // ── Music ───────────────────────────────────────────────────────────

    private void music(int what) {
        AudioManager audio = link.context.getSystemService(AudioManager.class);
        if (what >= 0 && what < KEYS.length) {
            audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, KEYS[what]));
            audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, KEYS[what]));
        } else {
            audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, what == 4 ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER, 0);
        }
        link.main.removeCallbacks(song);
        link.main.postDelayed(song, 700); // once the player has done it
    }

    /** The song's name is only known while LNbook may see notifications. */
    private void tellSong() {
        AudioManager audio = link.context.getSystemService(AudioManager.class);
        String title = "";
        String artist = "";
        long length = 0;
        long at = 0;
        boolean playing = audio.isMusicActive();
        if (WatchNotices.allowed(link.context)) {
            try {
                List<MediaController> players = link.context.getSystemService(MediaSessionManager.class)
                    .getActiveSessions(new ComponentName(link.context, WatchNotices.class));
                MediaMetadata about = players.isEmpty() ? null : players.get(0).getMetadata();
                PlaybackState now = players.isEmpty() ? null : players.get(0).getPlaybackState();
                if (about != null) {
                    title = about.getString(MediaMetadata.METADATA_KEY_TITLE);
                    artist = about.getString(MediaMetadata.METADATA_KEY_ARTIST);
                    length = Math.max(0, about.getLong(MediaMetadata.METADATA_KEY_DURATION)) / 1000;
                }
                if (now != null) {
                    playing = now.getState() == PlaybackState.STATE_PLAYING;
                    at = Math.max(0, now.getPosition()) / 1000;
                }
            } catch (SecurityException notAllowed) {
                // Switched off a moment ago
            }
        }
        int volume = audio.getStreamVolume(AudioManager.STREAM_MUSIC) * 100 / Math.max(1, audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        link.reply(2003, new WatchWire.Fields().put(1, playing ? 1 : 2).put(2, volume)
            .put(3, title, 96).put(4, artist, 64).put(5, length).put(6, at).done());
    }
}
