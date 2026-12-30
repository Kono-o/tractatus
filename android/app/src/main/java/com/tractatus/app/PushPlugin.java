package com.tractatus.app;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.service.notification.StatusBarNotification;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONException;
import org.json.JSONObject;
import org.unifiedpush.android.connector.UnifiedPush;

/**
 * The phone's own notifications. Google Play services keep a line open for every app on the phone, and
 * give this one an address on it that the website can send to, as they do for a browser. There is no
 * Google project behind it. What comes in is PushReceiver's.
 */
@CapacitorPlugin(name = "Push", permissions = @Permission(alias = PushPlugin.SHOW, strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class PushPlugin extends Plugin {

    static final String SHOW = "show";
    static final String INSTANCE = "default";
    private static final String PLAY = "com.google.android.gms";
    private static final long PATIENCE_MS = 20_000;

    /** The page, while there is one. */
    private static volatile PushPlugin page;

    /** Somebody is looking at the app. Not so once it is minimised, or the screen goes dark. */
    static volatile boolean inFront = false;

    private final Handler main = new Handler(Looper.getMainLooper());
    private PluginCall waiting;

    @Override
    public void load() {
        page = this;
        PushReceiver.makeChannels(getContext());
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        inFront = true;
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        inFront = false;
    }

    @Override
    protected void handleOnDestroy() {
        inFront = false;
        if (page == this) page = null;
    }

    private String leave() {
        try {
            getContext().getPackageManager().getPackageInfo(PLAY, 0);
        } catch (PackageManager.NameNotFoundException e) {
            return "never";
        }
        // Up to Android 12 nobody has to be asked, and it can still be turned off.
        boolean may = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || getPermissionState(SHOW) == PermissionState.GRANTED;
        if (may) return NotificationManagerCompat.from(getContext()).areNotificationsEnabled() ? "granted" : "denied";
        return getPermissionState(SHOW) == PermissionState.DENIED ? "denied" : "prompt";
    }

    private void answer(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("leave", leave());
        call.resolve(ret);
    }

    @PluginMethod
    public void allowed(PluginCall call) {
        answer(call);
    }

    @PluginMethod
    public void ask(PluginCall call) {
        if ("prompt".equals(leave())) requestPermissionForAlias(SHOW, call, "asked");
        else answer(call);
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        answer(call);
    }

    /** Asks for the address again each time, as it may have changed. PushReceiver hears it. */
    @PluginMethod
    public void address(PluginCall call) {
        String key = call.getString("key", "");
        main.post(() -> {
            if (waiting != null) waiting.reject("Asked again.");
            waiting = call;
            main.postDelayed(() -> {
                if (waiting == call) failed("Google Play services did not answer. Try again in a moment.");
            }, PATIENCE_MS);
            try {
                UnifiedPush.saveDistributor(getContext(), getContext().getPackageName());
                UnifiedPush.register(getContext(), INSTANCE, null, key);
            } catch (Exception e) {
                failed("Notifications could not be turned on.");
            }
        });
    }

    private void failed(String why) {
        if (waiting == null) return;
        waiting.reject(why);
        waiting = null;
    }

    static void found(String endpoint, String key, String secret) {
        PushPlugin there = page;
        if (there == null) return;
        there.main.post(() -> {
            if (there.waiting == null) return;
            JSObject ret = new JSObject();
            ret.put("endpoint", endpoint);
            ret.put("key", key);
            ret.put("secret", secret);
            there.waiting.resolve(ret);
            there.waiting = null;
        });
    }

    static void refused(boolean offline) {
        PushPlugin there = page;
        if (there != null) there.main.post(() -> there.failed(offline ? "You appear to be offline. Reconnect and try again." : "Notifications could not be turned on. Try again in a moment."));
    }

    /** Something came while somebody was looking at the app, which shows it. False when it cannot, as while it still starts. */
    static boolean news(JSONObject news) {
        PushPlugin there = page;
        if (there == null || !there.hasListeners("news")) return false;
        try {
            there.notifyListeners("news", JSObject.fromJSONObject(news));
            return true;
        } catch (JSONException e) {
            return false;
        }
    }

    @PluginMethod
    public void leave(PluginCall call) {
        SharedPreferences kept = PushReceiver.kept(getContext());
        JSObject ret = new JSObject();
        ret.put("endpoint", kept.getString(PushReceiver.ENDPOINT, null));
        kept.edit().remove(PushReceiver.ENDPOINT).apply();
        UnifiedPush.unregister(getContext(), INSTANCE);
        call.resolve(ret);
    }

    @PluginMethod
    public void clear(PluginCall call) {
        String tag = call.getString("tag");
        NotificationManagerCompat shown = NotificationManagerCompat.from(getContext());
        if (tag == null) shown.cancelAll();
        else if (!tag.endsWith("*")) shown.cancel(tag, PushReceiver.ID);
        else {
            String start = tag.substring(0, tag.length() - 1);
            for (StatusBarNotification one : shown.getActiveNotifications()) {
                if (one.getTag() != null && one.getTag().startsWith(start)) shown.cancel(one.getTag(), one.getId());
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void settings(PluginCall call) {
        String app = getContext().getPackageName();
        Intent intent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, app)
            : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + app));
        getActivity().startActivity(intent);
        call.resolve();
    }
}
