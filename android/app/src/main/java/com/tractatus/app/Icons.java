package com.tractatus.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Which entry in the launcher is on. None of them is what runs, see EntryActivity. */
final class Icons {

    /**
     * The entries that go by names of their own. All the others are called after their icon. The second
     * is the dark one of 2.0, for phones that have it on their home screen.
     */
    private static final String DARK_ENTRY = "com.tractatus.app.MainActivity";
    private static final String OLD_DARK_ENTRY = "com.tractatus.app.MainActivityDark";
    private static final String LIGHT_ENTRY = "com.tractatus.app.LauncherLight";
    /** As in icons.json. */
    private static final String DARK = "shut_white_none_glow_night";
    private static final String LIGHT = "open_black_none_glow_day";

    private static final String PREFS = "icon";
    private static final String PLAN = "plan";

    private Icons() {}

    /** From when on each icon is worn, the first being the one for now: `[{ at, icon }]`. */
    static void keep(Context context, String plan, String image) {
        prefs(context).edit().putString(PLAN, plan).putString("image", image).apply();
    }

    static Bitmap decode(String image) {
        if (image == null || image.length() > 300000 || !image.startsWith("data:image/")) return null;
        try {
            byte[] bytes = Base64.decode(image.substring(image.indexOf(',') + 1), Base64.DEFAULT);
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
            if (bounds.outWidth > 512 || bounds.outHeight > 512) return null;
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }

    static Bitmap artwork(Context context, String launcher) {
        // Scheduled festive marks have a named occasion in place of the usual ornament.
        if (!launcher.matches("ic_launcher_(open|shut)_[a-z]+_(none|ring|rays|stars|frame)_.*")) return null;
        return decode(prefs(context).getString("image", null));
    }

    /** Puts on what is due, and comes back when that changes. */
    static void wear(Context context) {
        String plan = prefs(context).getString(PLAN, null);
        // Not told yet, as right after an update: whatever is on stays.
        if (plan == null) return;
        try {
            JSONArray steps = new JSONArray(plan);
            long now = System.currentTimeMillis();
            String due = null;
            for (int i = 0; i < steps.length(); i++) {
                JSONObject step = steps.getJSONObject(i);
                if (i > 0 && step.getLong("at") > now) {
                    comeBack(context, step.getLong("at"));
                    break;
                }
                due = step.getString("icon");
            }
            if (due != null) put(context, due);
        } catch (JSONException e) {
            // Nothing the page would write.
        }
    }

    /** Whenever the phone is awake anyway around then. */
    private static void comeBack(Context context, long at) {
        PendingIntent call = PendingIntent.getBroadcast(context, 0, new Intent(context, IconReceiver.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        context.getSystemService(AlarmManager.class).set(AlarmManager.RTC, at, call);
    }

    /** Resolve the enabled alias, including custom eyes and scheduled holiday changes. */
    static int launcher(Context context) {
        Intent intent = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(context.getPackageName());
        for (ResolveInfo entry : context.getPackageManager().queryIntentActivities(intent, 0)) {
            int icon = entry.activityInfo.getIconResource();
            if (icon != 0) return icon;
        }
        return context.getApplicationInfo().icon;
    }

    private static void put(Context context, String icon) {
        PackageManager packages = context.getPackageManager();
        String wanted = icon.equals(DARK) ? DARK_ENTRY : icon.equals(LIGHT) ? LIGHT_ENTRY : "com.tractatus.app.Icon_" + icon;
        if (!exists(context, wanted)) wanted = later(context, icon);
        if (wanted.equals(DARK_ENTRY) && isOn(context, OLD_DARK_ENTRY)) wanted = OLD_DARK_ENTRY;
        // The new one first, so that there is never a moment without any.
        turn(context, wanted, true);
        Intent launcher = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(context.getPackageName());
        // Only those that are on are found, of more than a thousand.
        for (ResolveInfo found : packages.queryIntentActivities(launcher, 0)) {
            if (!found.activityInfo.name.equals(wanted)) turn(context, found.activityInfo.name, false);
        }
    }

    /** Until 2.8 a holiday was on whatever ground was chosen, "shut_white_eid_cloth_red". Now it has one of its own. */
    private static String later(Context context, String icon) {
        String[] parts = icon.split("_");
        String own = parts.length < 5 ? "" : "com.tractatus.app.Icon_" + parts[0] + "_" + parts[1] + "_" + parts[2] + "_fete_" + parts[2];
        return exists(context, own) ? own : DARK_ENTRY;
    }

    private static boolean exists(Context context, String entry) {
        try {
            context.getPackageManager().getActivityInfo(new ComponentName(context, entry), PackageManager.MATCH_DISABLED_COMPONENTS);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    private static boolean isOn(Context context, String entry) {
        int now = context.getPackageManager().getComponentEnabledSetting(new ComponentName(context, entry));
        // As the manifest has it: only the first one is on.
        return now == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT ? DARK_ENTRY.equals(entry) : now == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    }

    private static void turn(Context context, String entry, boolean on) {
        if (isOn(context, entry) == on) return;
        int state = on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
        context.getPackageManager().setComponentEnabledSetting(new ComponentName(context, entry), state, PackageManager.DONT_KILL_APP);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
