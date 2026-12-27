package com.lifetracker.app;

import android.app.Activity;
import android.content.Intent;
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

/** Saving a file and sharing a link: a web page inside an app can do neither. Used by src/lib/phone.js. */
@CapacitorPlugin(name = "Phone")
public class PhonePlugin extends Plugin {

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

    @PluginMethod
    public void share(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, call.getString("text"));
        getActivity().startActivity(Intent.createChooser(send, null));
        call.resolve();
    }
}
