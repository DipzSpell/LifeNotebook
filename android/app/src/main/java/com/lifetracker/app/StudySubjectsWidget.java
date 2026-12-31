package com.lifetracker.app;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.text.TextPaint;
import android.text.TextUtils;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/** How today's study time is split over the subjects. Small: only the ring. */
public class StudySubjectsWidget extends LnWidget {

    /** The same widget, placed smaller or larger; see LnWidget.ALL. */
    public static class Small extends StudySubjectsWidget {}

    public static class Large extends StudySubjectsWidget {}

    /** Checked to stay apart for colour-blind eyes, in this order; the last is for the rest. */
    private static final int[] COLORS = { 0xFF3987E5, 0xFFD95926, 0xFF199E70, 0xFFC98500, 0xFF7B7683 };
    private static final int PADDING = 16;
    private static final int ROW = 42;

    @Override
    RemoteViews build(Context context, JSONObject data, String today, int width, int height) {
        JSONObject study = data == null ? null : data.optJSONObject("study");
        if (study == null) return signedOut(context);

        boolean tall = height > width * 0.85f && height >= 250;
        boolean small = !tall && width < SMALL;
        float r = small ? Math.min(width, height) / 2f - PADDING
            : tall ? Math.min(width * 0.27f, (height - 3 * PADDING - 2 * ROW) / 2f)
            : Math.min(width * 0.21f, height / 2f - PADDING);
        float listTop = tall ? PADDING * 2 + 2 * r : PADDING;
        int rows = small ? COLORS.length : Math.max(1, Math.min(COLORS.length, (int) ((height - PADDING - listTop) / ROW)));
        List<StudyData.Subject> subjects = fold(context, StudyData.todaySubjects(study, today), rows);
        int minutes = StudyData.minutes(study, today);
        String total = StudyWidget.text(context, minutes);

        StringBuilder said = new StringBuilder(context.getString(R.string.widget_subjects_today)).append(": ").append(total);
        for (StudyData.Subject one : subjects) said.append(", ").append(one.name).append(' ').append(StudyWidget.text(context, one.minutes));

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_picture);
        views.setOnClickPendingIntent(android.R.id.background, openPage(context, "/study"));
        views.setContentDescription(R.id.picture, said);
        views.setImageViewBitmap(R.id.picture, WidgetArt.picture(context, width, height, (canvas, paint) -> {
            float x = small || tall ? width / 2f : PADDING + r;
            float y = tall ? PADDING + r : height / 2f;
            WidgetArt.ring(context, canvas, paint, x, y, r, 0, R.color.widget_ring_on_black, total, context.getString(R.string.widget_subjects_today));
            slices(context, canvas, paint, x, y, r, subjects);
            if (small) return;
            float left = tall ? PADDING + 8 : 2 * PADDING + 2 * r + 6;
            if (subjects.isEmpty()) {
                paint.setTextAlign(tall ? Paint.Align.CENTER : Paint.Align.LEFT);
                line(canvas, paint, context.getString(R.string.widget_subjects_none), tall ? width / 2f : left, tall ? listTop + 20 : height / 2f, 14, context.getColor(R.color.widget_text_soft), false, tall ? width - 2 * PADDING : width - left - PADDING);
                return;
            }
            paint.setTextAlign(Paint.Align.LEFT);
            float top = tall ? listTop : (height - ROW * subjects.size()) / 2f;
            for (int i = 0; i < subjects.size(); i++) {
                float middle = top + ROW * (i + 0.5f);
                paint.setColor(COLORS[colorOf(context, subjects, i)]);
                canvas.drawCircle(left + 5, middle - 8, 5, paint);
                line(canvas, paint, StudyWidget.text(context, subjects.get(i).minutes), left + 20, middle - 8, 16, context.getColor(R.color.widget_text), true, width - left - 20 - PADDING);
                line(canvas, paint, subjects.get(i).name, left + 20, middle + 10, 13, context.getColor(R.color.widget_text_soft), false, width - left - 20 - PADDING);
            }
        }));
        return views;
    }

    /** The largest ones, and the others together, in as many rows as there are. */
    private static List<StudyData.Subject> fold(Context context, List<StudyData.Subject> all, int rows) {
        if (all.size() <= Math.min(rows, COLORS.length - 1)) return all;
        int own = Math.min(rows, COLORS.length) - 1;
        List<StudyData.Subject> some = new ArrayList<>(all.subList(0, own));
        int rest = 0;
        for (StudyData.Subject one : all.subList(own, all.size())) rest += one.minutes;
        some.add(new StudyData.Subject(context.getString(R.string.widget_subjects_others), rest));
        return some;
    }

    private static int colorOf(Context context, List<StudyData.Subject> subjects, int i) {
        return i == subjects.size() - 1 && subjects.get(i).name.equals(context.getString(R.string.widget_subjects_others)) ? COLORS.length - 1 : i;
    }

    private static void slices(Context context, Canvas canvas, Paint paint, float x, float y, float r, List<StudyData.Subject> subjects) {
        float total = 0;
        for (StudyData.Subject one : subjects) total += one.minutes;
        if (total == 0) return;
        float thick = WidgetArt.ringWidth(r);
        float middle = r - thick / 2;
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.BUTT);
        paint.setStrokeWidth(thick);
        float gap = subjects.size() > 1 ? (float) Math.toDegrees(2.5 / middle) : 0;
        float from = -90;
        for (int i = 0; i < subjects.size(); i++) {
            float sweep = 360 * subjects.get(i).minutes / total;
            paint.setColor(COLORS[colorOf(context, subjects, i)]);
            canvas.drawArc(x - middle, y - middle, x + middle, y + middle, from + gap / 2, Math.max(1, sweep - gap), false, paint);
            from += sweep;
        }
        paint.setStyle(Paint.Style.FILL);
    }

    private static void line(Canvas canvas, Paint paint, String text, float x, float y, float size, int color, boolean bold, float room) {
        paint.setTextSize(size);
        paint.setFakeBoldText(bold);
        paint.setColor(color);
        WidgetArt.text(canvas, paint, TextUtils.ellipsize(text, new TextPaint(paint), room, TextUtils.TruncateAt.END).toString(), x, y);
        paint.setFakeBoldText(false);
    }
}
