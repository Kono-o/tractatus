package com.tractatus.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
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
    static void keep(Context context, String plan) {
        prefs(context).edit().putString(PLAN, plan).apply();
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

    private static void put(Context context, String icon) {
        PackageManager packages = context.getPackageManager();
        String wanted = icon.equals(DARK) ? DARK_ENTRY : icon.equals(LIGHT) ? LIGHT_ENTRY : "com.tractatus.app.Icon_" + icon;
        if (!exists(context, wanted)) wanted = DARK_ENTRY;
        if (wanted.equals(DARK_ENTRY) && isOn(context, OLD_DARK_ENTRY)) wanted = OLD_DARK_ENTRY;
        // The new one first, so that there is never a moment without any.
        turn(context, wanted, true);
        Intent launcher = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(context.getPackageName());
        // Only those that are on are found, of more than a thousand.
        for (ResolveInfo found : packages.queryIntentActivities(launcher, 0)) {
            if (!found.activityInfo.name.equals(wanted)) turn(context, found.activityInfo.name, false);
        }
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
