package com.tractatus.app;

import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.Bitmap;
import android.graphics.drawable.Icon;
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

    /** Somebody is looking at the app. */
    static volatile boolean seen = false;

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
        seen = true;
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
     * What the app looks like in the launcher, now and on the holidays to come. Some launchers restart an
     * app whose entry changes, so it waits until nobody looks.
     */
    @PluginMethod
    public void setIcon(PluginCall call) {
        JSArray plan = call.getArray("plan");
        if (plan != null) Icons.keep(getContext(), plan.toString(), call.getString("image"));
        call.resolve();
    }

    @PluginMethod
    public void pinIcon(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ShortcutManager manager = getContext().getSystemService(ShortcutManager.class);
            Bitmap image = Icons.decode(call.getString("image"));
            if (image != null && manager != null && manager.isRequestPinShortcutSupported()) {
                ShortcutInfo shortcut = new ShortcutInfo.Builder(getContext(), "tractatus-custom")
                    .setShortLabel("Tractatus")
                    .setIcon(Icon.createWithBitmap(image))
                    .setIntent(new Intent(getContext(), HomeActivity.class).setAction(Intent.ACTION_MAIN))
                    .build();
                try {
                    if (manager.getPinnedShortcuts().stream().anyMatch(item -> shortcut.getId().equals(item.getId()))
                            ? manager.updateShortcuts(java.util.Collections.singletonList(shortcut))
                            : manager.requestPinShortcut(shortcut, null)) {
                        call.resolve();
                        return;
                    }
                } catch (RuntimeException ignored) {
                    // The launcher may have changed while the sheet was open.
                }
            }
        }
        call.reject("This launcher cannot pin the icon.");
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        seen = false;
        Icons.wear(getContext());
    }
}
