package com.lifetracker.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Set;

/**
 * Google and GitHub sign-in happen in the browser, which then opens
 * com.lifetracker.app://login?code=… to come back here. Passes that address to
 * src/context/AuthContext.jsx, which finishes the sign-in.
 */
@CapacitorPlugin(name = "LoginLink")
public class LoginLinkPlugin extends Plugin {

    /** The app was closed while the browser was open. */
    @Override
    public void load() {
        pass(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        pass(intent);
    }

    private void pass(Intent intent) {
        Uri link = intent == null ? null : intent.getData();
        if (link == null || !"com.lifetracker.app".equals(link.getScheme())) return;
        // A code works once, and Android sends old links again when it restores the app
        SharedPreferences prefs = getContext().getSharedPreferences("login_link", Context.MODE_PRIVATE);
        Set<String> used = new HashSet<>(prefs.getStringSet("used", new HashSet<>()));
        if (!used.add(Integer.toHexString(link.toString().hashCode()))) return;
        prefs.edit().putStringSet("used", used).apply();
        notifyListeners("link", new JSObject().put("url", link.toString()), true); // kept until the page listens
    }
}
