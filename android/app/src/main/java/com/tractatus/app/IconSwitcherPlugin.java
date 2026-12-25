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

/** What the phone shows around the page, which follows the theme chosen inside the app. */
@CapacitorPlugin(name = "IconSwitcher")
public class IconSwitcherPlugin extends Plugin {

    private static final String MAIN_ALIAS = "com.tractatus.app.MainActivity";
    private static final String DARK_ALIAS = "com.tractatus.app.MainActivityDark";

    private int background = Color.BLACK;

    /** Behind the status and gesture bars, where an older WebView does not reach. */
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
