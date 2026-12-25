package com.tractatus.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import java.util.Locale;

/** What the phone shows around the page, which follows the theme chosen inside the app. */
@CapacitorPlugin(name = "IconSwitcher")
public class IconSwitcherPlugin extends Plugin {

    private static final String MAIN_ALIAS = "com.tractatus.app.MainActivity";
    private static final String DARK_ALIAS = "com.tractatus.app.MainActivityDark";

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

    @PluginMethod
    public void setIcon(PluginCall call) {
        String icon = call.getString("icon", "light");

        PackageManager pm = getContext().getPackageManager();
        ComponentName main = new ComponentName(getContext(), MAIN_ALIAS);
        ComponentName dark = new ComponentName(getContext(), DARK_ALIAS);

        if ("dark".equals(icon)) {
            pm.setComponentEnabledSetting(main,
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP);
            pm.setComponentEnabledSetting(dark,
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP);
        } else {
            pm.setComponentEnabledSetting(dark,
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP);
            pm.setComponentEnabledSetting(main,
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP);
        }

        call.resolve();
    }
}
