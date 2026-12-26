package com.tractatus.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** What the phone shows around the page, which follows the theme chosen inside the app. */
@CapacitorPlugin(name = "IconSwitcher")
public class IconSwitcherPlugin extends Plugin {

    /**
     * The entries in the launcher that go by names of their own. All the others are called after their
     * icon. The second is the dark one of 2.0, for phones that have it on their home screen.
     */
    private static final String DARK_ENTRY = "com.tractatus.app.MainActivity";
    private static final String OLD_DARK_ENTRY = "com.tractatus.app.MainActivityDark";
    private static final String LIGHT_ENTRY = "com.tractatus.app.LauncherLight";
    private static final String PREFS = "icon";
    private static final String CHOSEN = "chosen";
    /** How it was kept while there were only two. */
    private static final String LIGHT = "light";

    private int background = Color.BLACK;

    /** From this version on a WebView tells the page how far the bars reach, and Capacitor lets it. */
    private static final int WEBVIEW_KNOWS_INSETS = 140;

    /**
     * Before that, Capacitor keeps the page clear of the bars, which cuts its light off below the
     * clock. Here the page goes all the way there too, and is told how much of it is covered.
     */
    @Override
    protected void handleOnStart() {
        super.handleOnStart();
        if (webViewVersion() >= WEBVIEW_KNOWS_INSETS) return;
        View window = getActivity().getWindow().getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(window, (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            boolean typing = insets.isVisible(WindowInsetsCompat.Type.ime());
            view.setPadding(bars.left, 0, bars.right, typing ? insets.getInsets(WindowInsetsCompat.Type.ime()).bottom : 0);
            float density = getContext().getResources().getDisplayMetrics().density;
            tell("top", bars.top / density);
            tell("bottom", typing ? 0 : bars.bottom / density);
            return new WindowInsetsCompat.Builder(insets)
                .setInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(), Insets.NONE)
                .build();
        });
        ViewCompat.requestApplyInsets(window);
    }

    private void tell(String side, float px) {
        WebView web = getBridge().getWebView();
        String script = String.format(Locale.US, "document.documentElement?.style.setProperty('--safe-area-inset-%s','%.1fpx')", side, px);
        web.post(() -> web.evaluateJavascript(script, null));
    }

    private int webViewVersion() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return 0;
        try {
            return Integer.parseInt(WebView.getCurrentWebViewPackage().versionName.split("\\.")[0]);
        } catch (RuntimeException e) {
            return 0;
        }
    }

    /** Behind the page, for the moments it is not there. */
    @PluginMethod
    public void setBackground(PluginCall call) {
        background = Color.parseColor(call.getString("color", "#000000"));
        paint();
        call.resolve();
    }

    /** Capacitor puts the phone's own theme back whenever something about the screen changes. */
    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        paint();
    }

    private void paint() {
        getBridge().getWebView().post(() -> getActivity().getWindow().getDecorView().setBackgroundColor(background));
    }

    /** The page has drawn itself, so what the phone shows meanwhile can go. */
    @PluginMethod
    public void awake(PluginCall call) {
        HomeActivity.asleep = false;
        call.resolve();
    }

    /**
     * Which entry in the launcher is on. None of them is what runs, see EntryActivity. Some launchers
     * restart an app whose entry changes all the same, so it waits until nobody looks.
     */
    @PluginMethod
    public void setIcon(PluginCall call) {
        getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(CHOSEN, call.getString("icon", "dark")).apply();
        call.resolve();
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        SharedPreferences kept = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        List<String> entries = entries();
        String wanted = entryOf(kept.getString(CHOSEN, kept.getBoolean(LIGHT, false) ? "light" : "dark"));
        if (!entries.contains(wanted)) wanted = DARK_ENTRY;
        if (wanted.equals(DARK_ENTRY) && isOn(OLD_DARK_ENTRY)) wanted = OLD_DARK_ENTRY;
        // The new one first, so that there is never a moment without any.
        turn(wanted, true);
        for (String entry : entries) if (!entry.equals(wanted)) turn(entry, false);
    }

    private static String entryOf(String icon) {
        if (icon.isEmpty() || icon.equals("dark")) return DARK_ENTRY;
        if (icon.equals("light")) return LIGHT_ENTRY;
        return "com.tractatus.app.Icon" + icon.substring(0, 1).toUpperCase(Locale.ROOT) + icon.substring(1);
    }

    /** All there are in the manifest, on or off. */
    private List<String> entries() {
        List<String> found = new ArrayList<>();
        try {
            int flags = PackageManager.GET_ACTIVITIES | PackageManager.MATCH_DISABLED_COMPONENTS;
            for (ActivityInfo activity : getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), flags).activities) {
                if (EntryActivity.class.getName().equals(activity.targetActivity)) found.add(activity.name);
            }
        } catch (PackageManager.NameNotFoundException e) {
            // This is the app asking about itself.
        }
        return found;
    }

    private boolean isOn(String entry) {
        int now = getContext().getPackageManager().getComponentEnabledSetting(new ComponentName(getContext(), entry));
        // As the manifest has it: only the first one is on.
        return now == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT ? DARK_ENTRY.equals(entry) : now == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    }

    private void turn(String entry, boolean on) {
        if (isOn(entry) == on) return;
        int state = on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
        getContext().getPackageManager().setComponentEnabledSetting(new ComponentName(getContext(), entry), state, PackageManager.DONT_KILL_APP);
    }
}
