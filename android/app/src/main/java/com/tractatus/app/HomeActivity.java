package com.tractatus.app;

import android.graphics.Color;
import android.os.Bundle;
import android.os.SystemClock;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class HomeActivity extends BridgeActivity {

    /** However slow it is, nobody should be kept looking at a shut eye for longer. */
    private static final long PATIENCE_MS = 8_000;

    /** Until the page says that it has drawn itself. See IconSwitcherPlugin.awake. */
    static volatile boolean asleep = true;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        asleep = true;
        long since = SystemClock.uptimeMillis();
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        splash.setKeepOnScreenCondition(() -> asleep && SystemClock.uptimeMillis() - since < PATIENCE_MS);
        // The page begins with the same picture in the same place, so this one only has to vanish.
        splash.setOnExitAnimationListener((view) -> view.remove());
        // The bridge reads this list while it is being created, so it has to be complete first.
        registerPlugin(IconSwitcherPlugin.class);
        registerPlugin(FilesPlugin.class);
        registerPlugin(SharingPlugin.class);
        registerPlugin(UpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        // It is white until the page has drawn itself, which would be a flash in the dark.
        if (getBridge() != null) getBridge().getWebView().setBackgroundColor(Color.BLACK);
    }
}
