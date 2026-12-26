package com.tractatus.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;

/**
 * What the icons on the home screen open. It hands over to the app and is gone. Android closes
 * whatever was opened through an entry that gets switched off, and changing the icon does that. So
 * the app is opened by its own name, and `relinquishTaskIdentity` gives that name to the task too.
 */
public class EntryActivity extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // It never draws, so the picture the phone shows stays up until the app takes it down.
        SplashScreen.installSplashScreen(this).setKeepOnScreenCondition(() -> true);
        super.onCreate(savedInstanceState);
        startActivity(new Intent(this, HomeActivity.class));
        overridePendingTransition(0, 0);
        finish();
    }
}
