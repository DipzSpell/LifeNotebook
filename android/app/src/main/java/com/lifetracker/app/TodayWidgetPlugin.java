package com.lifetracker.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Set;

/** The web app's side of the home screen widgets; used by src/hooks/useWidget.js. */
@CapacitorPlugin(name = "TodayWidget")
public class TodayWidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        JSObject snapshot = call.getObject("snapshot");
        if (snapshot == null) {
            call.reject("snapshot is required");
            return;
        }
        JSArray ids = call.getArray("applied", new JSArray());
        Set<String> applied = new HashSet<>();
        for (int i = 0; i < ids.length(); i++) applied.add(ids.optString(i));
        WidgetStore.update(getContext(), snapshot, applied);
        SheetSyncJob.keepScheduled(getContext(), snapshot.optJSONObject("sheet") != null);
        LnWidget.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void pending(PluginCall call) {
        call.resolve(new JSObject().put("taps", WidgetStore.taps(getContext())));
    }

    @PluginMethod
    public void clear(PluginCall call) {
        WidgetStore.clear(getContext());
        SheetSyncJob.keepScheduled(getContext(), false);
        LnWidget.refreshAll(getContext());
        call.resolve();
    }

    /** Opens Android's own "add to home screen" dialog. */
    @PluginMethod
    public void pin(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        String name = call.getString("widget", "today");
        Class<?> widget = "habits".equals(name) ? HabitsWidget.class : "gym".equals(name) ? GymWidget.class : TodayWidget.class;
        boolean supported =
            manager.isRequestPinAppWidgetSupported() &&
            manager.requestPinAppWidget(new ComponentName(getContext(), widget), null, null);
        call.resolve(new JSObject().put("supported", supported));
    }
}
