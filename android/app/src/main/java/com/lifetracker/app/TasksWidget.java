package com.lifetracker.app;

import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** Only tasks: late ones, today's, and then what comes next. */
public class TasksWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends TasksWidget {}

    public static class Large extends TasksWidget {}

    // Heights in dp, matching res/layout/widget_tasks.xml and widget_item.xml
    private static final int FRAME = 66;
    private static final int ROW_HEIGHT = 44;
    private static final int MAX_ROWS = 12;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject day = data == null ? null : data.optJSONObject("days").optJSONObject(today);
        if (day == null) return signedOut(context);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_tasks);
        views.setOnClickPendingIntent(android.R.id.background, openApp(context));
        views.setViewVisibility(R.id.tasks_date, width < SMALL ? View.INVISIBLE : View.VISIBLE); // it also pushes the count to the end
        views.setTextViewText(R.id.tasks_date, TodayWidget.date(today, "EEEdMMM"));

        List<TodayWidget.Item> items = TodayWidget.items(context, day, today);
        items.removeIf(item -> !item.kind.equals("task"));
        views.setTextViewText(R.id.tasks_count, TodayWidget.count(context, items, null));

        Set<String> listed = new HashSet<>();
        for (TodayWidget.Item item : items) listed.add(item.id);
        JSONArray upcoming = data.optJSONArray("upcoming");
        for (int i = 0; upcoming != null && i < upcoming.length(); i++) {
            JSONObject task = upcoming.optJSONObject(i);
            // One due today that isn't listed is hidden there on purpose
            if (task == null || listed.contains(task.optString("id")) || task.optString("due").startsWith(today)) continue;
            String on = task.optString("due").substring(0, 10);
            String note = on.equals(WidgetArt.addDays(today, 1)) ? context.getString(R.string.widget_tomorrow) : TodayWidget.date(on, "dMMM");
            items.add(new TodayWidget.Item("task", task, task.optString("title"), note));
        }

        int rows = Math.max(1, Math.min(MAX_ROWS, (height - FRAME) / ROW_HEIGHT));
        TodayWidget.drawItems(context, views, items, today, rows, width, true);
        views.setViewVisibility(R.id.tasks_empty, items.isEmpty() ? View.VISIBLE : View.GONE);
        return views;
    }
}
