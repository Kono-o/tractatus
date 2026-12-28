package com.tractatus.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** A holiday begins or ends. While someone looks at the app it waits until they leave, see IconSwitcherPlugin. */
public class IconReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!IconSwitcherPlugin.seen) Icons.wear(context);
    }
}
