package com.lifetracker.app;

import android.content.Context;
import android.os.SystemClock;
import android.text.format.DateFormat;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Date;
import org.json.JSONObject;

/** The study timer with its buttons: start, take a break, stop. Large: also this week. See StudyData for what the buttons do. */
public class FocusWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends FocusWidget {}

    public static class Large extends FocusWidget {}

    // In dp, matching res/layout/widget_focus.xml
    private static final int PADDING = 14;
    private static final int HEAD = 2 * PADDING + 44 + 20 + 54 + 12;

    private static final int TALL_FROM = 230;
    private static final int LABEL_FROM = 135;
    private static final int SHORT_BELOW = 200;
    private static final int ICONS_BELOW = 150;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject study = data == null ? null : data.optJSONObject("study");
        if (study == null) return signedOut(context);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_focus);
        views.setOnClickPendingIntent(android.R.id.background, openPage(context, "/study"));

        JSONObject timer = study.optJSONObject("timer");
        JSONObject over = StudyData.over(study);
        long ends = timer == null ? 0 : timer.optLong("ends"); // 0 = paused
        boolean focus = timer != null && timer.optBoolean("focus");
        boolean narrow = width < SHORT_BELOW;
        // Without exact alarms the clock could run on past zero until the next redraw
        boolean clock = ends > 0 && canBeExact(context);
        String until = ends > 0 ? DateFormat.getTimeFormat(context).format(new Date(ends)) : "";

        views.setViewVisibility(R.id.focus_clock, clock ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.focus_time, clock ? View.GONE : View.VISIBLE);
        views.setChronometer(R.id.focus_clock, SystemClock.elapsedRealtime() + ends - System.currentTimeMillis(), null, clock);
        views.setChronometerCountDown(R.id.focus_clock, true);
        int color = context.getColor(timer == null || focus ? R.color.widget_green : R.color.widget_orange);
        views.setTextColor(R.id.focus_clock, color);
        views.setTextColor(R.id.focus_time, color);
        int size = narrow ? 28 : 34;
        views.setTextViewTextSize(R.id.focus_clock, TypedValue.COMPLEX_UNIT_SP, size);
        views.setTextViewTextSize(R.id.focus_time, TypedValue.COMPLEX_UNIT_SP, ends > 0 ? size * 0.7f : size);

        String time;
        String label;
        if (timer == null) {
            time = StudyWidget.text(context, StudyData.minutes(study, today));
            label = context.getString(over == null ? R.string.widget_focus_today : over.optBoolean("focus") ? R.string.widget_focus_over : R.string.widget_focus_break_over);
        } else if (ends == 0) {
            time = StudyWidget.text(context, StudyData.minutesLeft(timer));
            label = context.getString(R.string.widget_focus_paused);
        } else {
            time = context.getString(R.string.widget_study_until, until);
            String what = focus ? timer.optString("name") : context.getString(R.string.widget_focus_break);
            label = narrow || !clock ? what : context.getString(R.string.widget_focus_until, what, until);
        }
        views.setTextViewText(R.id.focus_time, StudyWidget.big(time));
        views.setTextViewText(R.id.focus_label, label);
        views.setViewVisibility(R.id.focus_label, height >= LABEL_FROM ? View.VISIBLE : View.GONE);

        Button start = new Button("focus", R.string.widget_focus_start, null, "▶");
        Button rest = new Button("break", R.string.widget_focus_break_for, StudyWidget.text(context, study.optInt("rest")), "☕");
        Button stop = new Button("stop", R.string.widget_focus_stop, null, "■");
        Button goOn = new Button("resume", R.string.widget_focus_go_on, null, "▶");
        // After a session a break comes first
        boolean studied = over != null && over.optBoolean("focus");
        Button first = timer == null ? (studied ? rest : start) : ends == 0 ? goOn : focus ? rest : start;
        Button second = timer != null ? stop : studied ? start : null;
        button(context, views, R.id.focus_first, first, second != null && width < ICONS_BELOW, narrow);
        button(context, views, R.id.focus_second, second, width < ICONS_BELOW, narrow);

        boolean tall = height >= TALL_FROM;
        views.setViewVisibility(R.id.focus_week, tall ? View.VISIBLE : View.GONE);
        if (tall) StudyWidget.drawWeek(context, views, R.id.focus_week, study, today, StudyData.goal(study), width - 2 * PADDING, height - HEAD, WidgetArt.ON_FOCUS);
        return views;
    }

    /** @param button null hides it */
    private static void button(Context context, RemoteViews views, int id, Button button, boolean icon, boolean narrow) {
        views.setViewVisibility(id, button == null ? View.GONE : View.VISIBLE);
        if (button == null) return;
        String text = context.getString(button.text, button.length);
        int shorter = button.text == R.string.widget_focus_break_for ? R.string.widget_focus_break : button.text == R.string.widget_focus_start ? R.string.widget_focus_start_short : button.text;
        views.setTextViewText(id, icon ? button.icon : narrow ? context.getString(shorter) : text);
        views.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, icon ? 20 : 14);
        views.setContentDescription(id, text);
        views.setOnClickPendingIntent(id, tapStudy(context, button.does));
    }

    private static final class Button {

        final String does;
        final int text;
        final String length;
        final String icon;

        Button(String does, int text, String length, String icon) {
            this.does = does;
            this.text = text;
            this.length = length;
            this.icon = icon;
        }
    }
}
