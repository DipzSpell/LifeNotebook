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
import java.util.Map;
import java.util.Set;

/** The web app's side of the home screen widgets; used by src/hooks/useWidget.js. */
@CapacitorPlugin(name = "TodayWidget")
public class TodayWidgetPlugin extends Plugin {

    /** Small, medium, large. The names used in src/hooks/useWidget.js. */
    private static final Map<String, Class<?>[]> WIDGETS = Map.ofEntries(
        Map.entry("today", new Class<?>[] { TodayWidget.Small.class, TodayWidget.class, TodayWidget.Large.class }),
        Map.entry("habits", new Class<?>[] { HabitsWidget.Small.class, HabitsWidget.class, HabitsWidget.Large.class }),
        Map.entry("gym", new Class<?>[] { GymWidget.Small.class, GymWidget.class, GymWidget.Large.class }),
        Map.entry("water", new Class<?>[] { WaterWidget.Small.class, WaterWidget.class, WaterWidget.Large.class }),
        Map.entry("tasks", new Class<?>[] { TasksWidget.Small.class, TasksWidget.class, TasksWidget.Large.class }),
        Map.entry("streak", new Class<?>[] { StreakWidget.Small.class, StreakWidget.class, StreakWidget.Large.class }),
        Map.entry("week", new Class<?>[] { WeekWidget.Small.class, WeekWidget.class, WeekWidget.Large.class }),
        Map.entry("countdown", new Class<?>[] { CountdownWidget.Small.class, CountdownWidget.class, CountdownWidget.Large.class }),
        Map.entry("study", new Class<?>[] { StudyWidget.Small.class, StudyWidget.class, StudyWidget.Large.class }),
        Map.entry("focus", new Class<?>[] { FocusWidget.Small.class, FocusWidget.class, FocusWidget.Large.class }),
        Map.entry("goal", new Class<?>[] { StudyGoalWidget.Small.class, StudyGoalWidget.class, StudyGoalWidget.Large.class }),
        Map.entry("subjects", new Class<?>[] { StudySubjectsWidget.Small.class, StudySubjectsWidget.class, StudySubjectsWidget.Large.class }),
        Map.entry("studymonth", new Class<?>[] { StudyMonthWidget.Small.class, StudyMonthWidget.class, StudyMonthWidget.Large.class }),
        Map.entry("mistakes", new Class<?>[] { MistakesWidget.Small.class, MistakesWidget.class, MistakesWidget.Large.class }),
        Map.entry("life", new Class<?>[] { DotsWidget.LifeSmall.class, DotsWidget.Life.class, DotsWidget.LifeLarge.class }),
        Map.entry("year", new Class<?>[] { DotsWidget.YearSmall.class, DotsWidget.Year.class, DotsWidget.YearLarge.class }),
        Map.entry("deadline", new Class<?>[] { DotsWidget.GoalSmall.class, DotsWidget.Goal.class, DotsWidget.GoalLarge.class })
    );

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
        LockWallpaper.refreshSoon(getContext());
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
        LockWallpaper.refreshSoon(getContext());
        call.resolve();
    }

    /** Puts life, year or goal on the lock screen, or takes it off with ""; without `kind` it only tells which one is there. */
    @PluginMethod
    public void wallpaper(PluginCall call) {
        boolean supported = LockWallpaper.isSupported(getContext());
        LockWallpaper.choose(getContext(), supported ? call.getString("kind") : null, kind -> call.resolve(new JSObject().put("kind", kind).put("supported", supported)));
    }

    /** Opens Android's own "add to home screen" dialog. */
    @PluginMethod
    public void pin(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        String name = call.getString("widget", "today");
        Class<?>[] sizes = WIDGETS.get(name);
        if (sizes == null) {
            call.reject("Unknown widget: " + name);
            return;
        }
        String size = call.getString("size", "medium");
        Class<?> widget = sizes["small".equals(size) ? 0 : "large".equals(size) ? 2 : 1];
        boolean supported =
            manager.isRequestPinAppWidgetSupported() &&
            manager.requestPinAppWidget(new ComponentName(getContext(), widget), null, null);
        call.resolve(new JSObject().put("supported", supported));
    }
}
