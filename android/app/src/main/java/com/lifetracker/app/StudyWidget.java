package com.lifetracker.app;

import android.content.Context;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.format.DateFormat;
import android.text.style.RelativeSizeSpan;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Date;
import java.util.List;
import org.json.JSONObject;

/** How long was studied today, and until when the timer runs. Wider: also this week. Large: also each subject. See studySnapshot in src/lib/study.js. */
public class StudyWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends StudyWidget {}

    public static class Large extends StudyWidget {}

    // In dp, matching res/layout/widget_study.xml and widget_study_tall.xml
    private static final int PADDING = 14;
    private static final int GAP = 14;
    private static final int TALL_HEAD = 2 * 16 + 96 + 12;
    private static final int ROW_HEIGHT = 32;

    private static final int WEEK_FROM = 230;
    private static final int TALL_FROM = 250;
    private static final int LINE_FROM = 130;
    private static final int SHORT_BELOW = 150;
    private static final int NARROW_BELOW = 135;
    private static final int ICON_FROM = 165;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject study = data == null ? null : data.optJSONObject("study");
        if (study == null) return signedOut(context);

        boolean tall = height >= TALL_FROM;
        RemoteViews views = new RemoteViews(context.getPackageName(), tall ? R.layout.widget_study_tall : R.layout.widget_study);
        views.setOnClickPendingIntent(android.R.id.background, openPage(context, "/study"));

        JSONObject timer = study.optJSONObject("timer");
        long ends = timer == null ? 0 : timer.optLong("ends"); // 0 = paused
        boolean over = StudyData.over(study) != null;

        int goal = Math.max(1, study.optInt("goal", 1));
        int minutes = StudyData.minutes(study, today);
        views.setTextViewText(R.id.study_minutes, big(text(context, minutes)));
        views.setTextViewTextSize(R.id.study_minutes, TypedValue.COMPLEX_UNIT_SP, width < NARROW_BELOW ? 25 : 32);
        views.setTextViewTextSize(R.id.study_timer, TypedValue.COMPLEX_UNIT_SP, width < NARROW_BELOW ? 12 : 14);
        views.setTextViewText(R.id.study_goal, minutes >= goal ? context.getString(R.string.widget_study_reached) : context.getString(R.string.widget_study_goal, text(context, goal)));
        views.setProgressBar(R.id.study_line, goal, Math.min(goal, minutes), false);

        String state = null;
        if (over) state = context.getString(R.string.widget_study_over);
        else if (ends > 0) state = context.getString(timer.optBoolean("focus") ? R.string.widget_study_until : R.string.widget_study_break, DateFormat.getTimeFormat(context).format(new Date(ends)));
        else if (timer != null) state = context.getString(R.string.widget_study_paused, text(context, StudyData.minutesLeft(timer)));
        if (state != null && ends == 0 && width < SHORT_BELOW) state = context.getString(R.string.widget_study_paused_short);
        if (tall && state != null && !over && timer.optBoolean("focus")) state += " · " + timer.optString("name");
        views.setViewVisibility(R.id.study_timer, state == null ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.study_timer, state == null ? "" : state);

        views.setViewVisibility(R.id.study_line, tall || height >= LINE_FROM || state == null ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.study_icon, !tall && height >= ICON_FROM ? View.VISIBLE : View.GONE);

        boolean week = tall || width >= WEEK_FROM;
        views.setViewVisibility(R.id.study_week, week ? View.VISIBLE : View.GONE);
        if (tall) {
            List<StudyData.Subject> subjects = StudyData.weekSubjects(study, today);
            int room = Math.max(60, height - TALL_HEAD);
            boolean list = !subjects.isEmpty() && room >= 100 + 10 + ROW_HEIGHT;
            int bars = list ? Math.max(100, room * 2 / 5) : room;
            drawWeek(context, views, R.id.study_week, study, today, goal, width - 2 * 16, bars, WidgetArt.ON_STUDY);
            views.setViewVisibility(R.id.study_rows, list ? View.VISIBLE : View.GONE);
            views.removeAllViews(R.id.study_rows);
            for (int i = 0; list && i < Math.min(subjects.size(), (room - bars - 10) / ROW_HEIGHT); i++) {
                RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_streak_row);
                row.setTextViewText(R.id.streak_row_name, subjects.get(i).name);
                row.setTextViewText(R.id.streak_row_count, text(context, subjects.get(i).minutes));
                row.setTextColor(R.id.streak_row_count, context.getColor(R.color.widget_study_soft));
                views.addView(R.id.study_rows, row);
            }
        } else if (week) {
            drawWeek(context, views, R.id.study_week, study, today, goal, (width - 2 * PADDING - GAP) / 2, height - 2 * PADDING, WidgetArt.ON_STUDY);
        }
        return views;
    }

    /** @param colors see WidgetArt.bars */
    static void drawWeek(Context context, RemoteViews views, int image, JSONObject study, String today, int goal, int width, int height, int[] colors) {
        float[] shares = new float[7];
        int now = 0;
        float most = goal;
        String day = WidgetArt.mondayOf(today);
        for (int i = 0; i < 7; i++, day = WidgetArt.addDays(day, 1)) {
            shares[i] = StudyData.minutes(study, day);
            most = Math.max(most, shares[i]);
            if (day.equals(today)) now = i;
        }
        for (int i = 0; i < 7; i++) shares[i] /= most;
        views.setImageViewBitmap(image, WidgetArt.bars(context, shares, now, Math.max(70, width), Math.max(50, height), colors));
    }

    /** Large numbers with small letters, so that both fit in a small widget. */
    static CharSequence big(String text) {
        SpannableString result = new SpannableString(text);
        for (int i = 0; i < text.length(); i++) {
            if (!Character.isDigit(text.charAt(i))) result.setSpan(new RelativeSizeSpan(0.55f), i, i + 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        return result;
    }

    /** "1h 20m", as minutesText in src/lib/study.js writes it. */
    static String text(Context context, int minutes) {
        int hours = minutes / 60;
        if (hours == 0) return context.getString(R.string.widget_minutes, minutes);
        return minutes % 60 == 0 ? context.getString(R.string.widget_hours, hours) : context.getString(R.string.widget_hours_minutes, hours, minutes % 60);
    }
}
