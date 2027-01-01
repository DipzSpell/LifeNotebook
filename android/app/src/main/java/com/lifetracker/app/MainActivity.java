package com.lifetracker.app;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TodayWidgetPlugin.class);
        registerPlugin(LoginLinkPlugin.class);
        registerPlugin(PhonePlugin.class);
        registerPlugin(BandPlugin.class);
        registerPlugin(WatchPlugin.class);
        super.onCreate(savedInstanceState);

        // Without this, the back button closes the app from every page. See lnBack in src/lib/phone.js
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                getBridge().getWebView().evaluateJavascript("window.lnBack ? lnBack() : 'leave'", answer -> {
                    if ("\"leave\"".equals(answer)) moveTaskToBack(true);
                });
            }
        });
    }
}
