package com.lifetracker.app;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/** The app's pages and the watch. Used by src/lib/watchLink.js; the connection itself is WatchLink. */
@CapacitorPlugin(name = "Watch", permissions = { @Permission(alias = "calls", strings = { Manifest.permission.ANSWER_PHONE_CALLS }) })
public class WatchPlugin extends Plugin {

    private final WatchLink.Ear ear = this::notifyListeners;
    private WatchLink link;

    @Override
    public void load() {
        link = WatchLink.get(getContext());
        link.listen(ear);
    }

    private void onMain(Runnable work) {
        link.main.post(work);
    }

    /** Everything the page shows that Android knows. */
    private JSObject now() {
        SharedPreferences saved = link.saved();
        JSArray apps = new JSArray();
        Set<String> muted = saved.getStringSet("muted", Collections.emptySet());
        for (String one : saved.getStringSet("seen", Collections.emptySet())) {
            String[] parts = one.split("\n", 2);
            apps.put(new JSObject().put("id", parts[0]).put("name", parts[1]).put("on", !muted.contains(parts[0])));
        }
        return link.status()
            .put("stay", link.stays())
            .put("notices", saved.getBoolean("notices", false))
            .put("callerNames", saved.getBoolean("callerNames", false))
            .put("canRead", WatchNotices.included(getContext()))
            .put("mayRead", WatchNotices.allowed(getContext()))
            .put("mayAnswer", getPermissionState("calls") == PermissionState.GRANTED)
            .put("calls", link.pairedForCalls())
            .put("callNotes", WatchNotices.callNotes())
            .put("apps", apps);
    }

    @PluginMethod
    public void status(PluginCall call) {
        onMain(() -> call.resolve(now()));
    }

    @PluginMethod
    public void connect(PluginCall call) {
        String id = call.getString("id", "");
        if (!link.allowed() || !BluetoothAdapter.checkBluetoothAddress(id)) {
            call.reject("This watch can’t be reached. Search for it again.");
            return;
        }
        onMain(() -> {
            link.connect(id, call.getString("name", "Watch"), call.getString("account", ""));
            call.resolve();
        });
    }

    /** The watch from last time, if there is one. */
    @PluginMethod
    public void resume(PluginCall call) {
        onMain(() -> {
            link.resume(true);
            call.resolve(now());
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        onMain(() -> {
            link.disconnect(call.getString("account"));
            call.resolve();
        });
    }

    /** One command, as src/lib/watchWire.js wrote it. Answers with what the watch said. */
    @PluginMethod
    public void send(PluginCall call) {
        byte[] fields = Base64.decode(call.getString("fields", ""), Base64.NO_WRAP);
        int id = call.getInt("id", 0);
        int read = call.getInt("read", 0);
        onMain(() -> {
            if (!link.ready()) {
                call.reject("The watch is not connected.", "AWAY");
                return;
            }
            WatchLink.Answer answer = (answered, body) -> {
                if (body == null) call.reject("The watch did not accept this.", "REFUSED");
                else call.resolve(new JSObject().put("id", answered).put("fields", Base64.encodeToString(body, Base64.NO_WRAP)));
            };
            if (read > 0) link.read(read, answer);
            else link.send(id, fields, answer);
        });
    }

    /** A face from src/lib/watchFace.js. Answers when the watch has all of it. */
    @PluginMethod
    public void putFace(PluginCall call) {
        byte[] file = Base64.decode(call.getString("file", ""), Base64.NO_WRAP);
        onMain(() -> link.putFace(file, problem -> {
            if (problem == null) call.resolve();
            else call.reject("The face was not put on the watch.", problem);
        }));
    }

    @PluginMethod
    public void battery(PluginCall call) {
        onMain(() -> {
            link.readBattery();
            call.resolve();
        });
    }

    /** Health data that came in. It stays until saved() says how much of it is safe. */
    @PluginMethod
    public void data(PluginCall call) {
        onMain(() -> {
            byte[] data = link.data();
            call.resolve(new JSObject().put("data", Base64.encodeToString(data, Base64.NO_WRAP)).put("length", data.length));
        });
    }

    @PluginMethod
    public void saved(PluginCall call) {
        int length = call.getInt("length", 0);
        onMain(() -> {
            link.forgetData(length);
            call.resolve();
        });
    }

    /** stay, notices and callerNames are switches; app and on is one app in the list. */
    @PluginMethod
    public void set(PluginCall call) {
        onMain(() -> {
            SharedPreferences.Editor edit = link.saved().edit();
            for (String name : new String[] { "stay", "notices", "callerNames" }) {
                Boolean on = call.getBoolean(name);
                if (on != null) edit.putBoolean(name, on);
            }
            String app = call.getString("app");
            if (app != null) {
                Set<String> muted = new HashSet<>(link.saved().getStringSet("muted", Collections.emptySet()));
                if (Boolean.TRUE.equals(call.getBoolean("on", true))) muted.remove(app);
                else muted.add(app);
                edit.putStringSet("muted", muted);
            }
            edit.apply();
            WatchService.update(getContext());
            call.resolve(now());
        });
    }

    // ── What the user has to allow ──────────────────────────────────────

    @PluginMethod
    public void openNoticeSettings(PluginCall call) {
        open(call, Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
    }

    @PluginMethod
    public void openBluetoothSettings(PluginCall call) {
        open(call, Settings.ACTION_BLUETOOTH_SETTINGS);
    }

    private void open(PluginCall call, String page) {
        try {
            getActivity().startActivity(new Intent(page));
            call.resolve();
        } catch (ActivityNotFoundException missing) {
            call.reject("Your phone has no such settings page.");
        }
    }

    @PluginMethod
    public void allowAnswer(PluginCall call) {
        if (getPermissionState("calls") == PermissionState.GRANTED) call.resolve(now());
        else requestPermissionForAlias("calls", call, "answerAllowed");
    }

    @PermissionCallback
    private void answerAllowed(PluginCall call) {
        call.resolve(now());
    }

    @PluginMethod
    public void pairForCalls(PluginCall call) {
        onMain(() -> {
            if (!link.ready()) call.reject("The watch is not connected.", "AWAY");
            else link.pairForCalls((id, fields) -> {
                if (fields == null) call.reject("The watch could not be paired for calls.", "REFUSED");
                else call.resolve(now());
            });
        });
    }

    /** Android's own contact list. It hands over the one that was chosen, so no permission is needed. */
    @PluginMethod
    public void pickContact(PluginCall call) {
        try {
            startActivityForResult(call, new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI), "contactPicked");
        } catch (ActivityNotFoundException missing) {
            call.reject("Your phone has no contacts app.");
        }
    }

    @ActivityCallback
    private void contactPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri chosen = result.getData() == null ? null : result.getData().getData();
        String[] wanted = { ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER };
        try (Cursor row = chosen == null ? null : getContext().getContentResolver().query(chosen, wanted, null, null, null)) {
            if (row != null && row.moveToFirst()) call.resolve(new JSObject().put("name", row.getString(0)).put("number", row.getString(1)));
            else call.resolve();
        } catch (RuntimeException problem) {
            call.reject("This contact could not be read.");
        }
    }

    // ── Open and closed ─────────────────────────────────────────────────

    @Override
    protected void handleOnStart() {
        onMain(() -> {
            link.resume(true);
            WatchService.update(getContext()); // may have been refused in the background
        });
    }

    @Override
    protected void handleOnStop() {
        if (!link.stays() && !"confirm".equals(link.status().optString("state"))) onMain(link::pause);
    }

    @Override
    protected void handleOnDestroy() {
        link.stopListening(ear);
    }
}
