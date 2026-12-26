package com.tractatus.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.verify.domain.DomainVerificationManager;
import android.content.pm.verify.domain.DomainVerificationUserState;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

/**
 * Whether links to the website open in here. Android 12 and later decide that by themselves when they
 * install the app, by asking the website. That can fail, and whoever has the phone can turn it off.
 */
@CapacitorPlugin(name = "Links")
public class LinksPlugin extends Plugin {

    @PluginMethod
    public void state(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("here", Build.VERSION.SDK_INT < Build.VERSION_CODES.S || opensHere());
        call.resolve(ret);
    }

    @PluginMethod
    public void followed(PluginCall call) {
        HomeActivity.followed = true;
        call.resolve();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Uri app = Uri.parse("package:" + getContext().getPackageName());
        boolean direct = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S;
        try {
            getActivity().startActivity(new Intent(direct ? Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS : Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app));
        } catch (RuntimeException e) {
            // Not every phone has the page for it, but all have the one it is on.
            getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app));
        }
        call.resolve();
    }

    @androidx.annotation.RequiresApi(Build.VERSION_CODES.S)
    private boolean opensHere() {
        Context context = getContext();
        try {
            DomainVerificationUserState state = context.getSystemService(DomainVerificationManager.class).getDomainVerificationUserState(context.getPackageName());
            if (state == null) return true;
            if (!state.isLinkHandlingAllowed()) return false;
            for (int host : state.getHostToStateMap().values()) {
                if (host == DomainVerificationUserState.DOMAIN_STATE_NONE) return false;
            }
        } catch (PackageManager.NameNotFoundException | RuntimeException e) {
            // Without an answer there is nothing to complain about.
        }
        return true;
    }
}
