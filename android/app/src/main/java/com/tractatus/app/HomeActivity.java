package com.tractatus.app;

import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class HomeActivity extends BridgeActivity {

    /** However slow it is, nobody should be kept looking at a shut eye for longer. */
    private static final long PATIENCE_MS = 8_000;

    /** Until the page says that it has drawn itself. See IconSwitcherPlugin.awake. */
    static volatile boolean asleep = true;

    /** The page has gone where the link that opened the app leads. See LinksPlugin.followed. */
    static volatile boolean followed = false;
    private static final String PLACE = "place";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        asleep = true;
        long since = SystemClock.uptimeMillis();
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        splash.setKeepOnScreenCondition(() -> asleep && SystemClock.uptimeMillis() - since < PATIENCE_MS);
        // The page begins with the same picture in the same place, so this one only has to vanish.
        splash.setOnExitAnimationListener((view) -> view.remove());
        followed = false;
        Intent intent = getIntent();
        String place = savedInstanceState == null ? null : savedInstanceState.getString(PLACE);
        if (place != null) {
            // Android starts the window over when the wallpaper changes, for one. Whoever was reading goes on reading.
            intent.setAction(Intent.ACTION_VIEW).setData(Uri.parse(getPackageName() + "://" + place));
        } else if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
            // It comes with the link it was once opened with, days later as well.
            intent.setData(null);
        }
        // The bridge reads this list while it is being created, so it has to be complete first.
        registerPlugin(IconSwitcherPlugin.class);
        registerPlugin(FilesPlugin.class);
        registerPlugin(LinksPlugin.class);
        registerPlugin(PushPlugin.class);
        registerPlugin(SharingPlugin.class);
        registerPlugin(UpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        // It is white until the page has drawn itself, which would be a flash in the dark.
        if (getBridge() != null) getBridge().getWebView().setBackgroundColor(Color.BLACK);
    }

    @Override
    public void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        // Before the link was followed there is no place yet, and the link is still to come.
        String url = followed && getBridge() != null ? getBridge().getWebView().getUrl() : null;
        if (url == null) return;
        Uri at = Uri.parse(url);
        state.putString(PLACE, at.getEncodedPath() + (at.getEncodedQuery() == null ? "" : "?" + at.getEncodedQuery()));
    }
}
