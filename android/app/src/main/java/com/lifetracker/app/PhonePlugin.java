package com.lifetracker.app;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Saving a file, sharing a link, and the shortcuts on the app icon. Used by src/lib/phone.js. */
@CapacitorPlugin(name = "Phone")
public class PhonePlugin extends Plugin {

    /** The app was closed when a shortcut was tapped. */
    @Override
    public void load() {
        openPath(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        openPath(intent);
    }

    /** "path" comes from res/xml/shortcuts.xml. */
    private void openPath(Intent intent) {
        String path = intent == null ? null : intent.getStringExtra("path");
        // From the recent apps list Android sends the old one again
        if (path == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        intent.removeExtra("path"); // Capacitor hands over the first one twice
        notifyListeners("open", new JSObject().put("path", path), true); // kept until the page listens
    }

    /** Asks where to put the file, then writes it there. */
    @PluginMethod
    public void save(PluginCall call) {
        Intent choose = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "text/plain"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("name"));
        startActivityForResult(call, choose, "write");
    }

    @ActivityCallback
    private void write(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri place = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (place == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(place, "wt")) {
            out.write(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            call.reject("The file could not be saved.", e);
            return;
        }
        call.resolve(new JSObject().put("saved", true));
    }

    /** Why the app died last time, once. See LNbookApp. */
    @PluginMethod
    public void lastCrash(PluginCall call) {
        SharedPreferences crashes = LNbookApp.crashes(getContext());
        JSObject answer = new JSObject().put("text", crashes.getString("text", "")).put("version", crashes.getString("version", ""));
        crashes.edit().clear().apply();
        call.resolve(answer);
    }

    @PluginMethod
    public void share(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, call.getString("text"));
        getActivity().startActivity(Intent.createChooser(send, null));
        call.resolve();
    }
}
