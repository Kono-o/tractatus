package com.tractatus.app;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;

/**
 * Puts a newer version of this app over itself, from a file that src/lib/native/updater.ts has
 * downloaded. Android 12 and later let an app do that without asking each time, so there it can also
 * wait until nobody is looking.
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    /** Long enough that choosing a picture in another app is not taken for leaving. */
    private static final long AWAY_MS = 60_000;

    private final Handler clock = new Handler(Looper.getMainLooper());
    private String action;
    private PluginCall waiting;
    private volatile boolean visible = true;

    private volatile File whenAway;
    private String whenAwaySha;
    private long leftAt;

    private final Runnable onAway = () -> {
        // A frozen app runs this the moment it is opened again, which is the wrong moment.
        boolean late = SystemClock.elapsedRealtime() - leftAt > AWAY_MS * 2;
        if (visible || late || whenAway == null || !canInstall()) return;
        File apk = whenAway;
        String sha = whenAwaySha;
        new Thread(() -> {
            try {
                commit(apk, sha);
            } catch (Exception ignored) {
                // It is offered again at the next start.
            }
        }).start();
    };

    private final BroadcastReceiver results = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent ask = askingIntent(intent);
                // Never over whatever else someone is doing.
                if (ask != null && visible) getActivity().startActivity(ask);
                else context.getPackageManager().getPackageInstaller().abandonSession(intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, 0));
                return;
            }
            if (waiting == null) return;
            // Success is not heard of here: by then this process has been replaced.
            if (status == PackageInstaller.STATUS_SUCCESS) waiting.resolve();
            else waiting.reject(intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE), reason(status));
            waiting = null;
        }
    };

    @Override
    public void load() {
        action = getContext().getPackageName() + ".UPDATE_RESULT";
        ContextCompat.registerReceiver(getContext(), results, new IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void handleOnDestroy() {
        clock.removeCallbacks(onAway);
        getContext().unregisterReceiver(results);
    }

    @Override
    protected void handleOnStart() {
        visible = true;
        whenAway = null;
        clock.removeCallbacks(onAway);
    }

    @Override
    protected void handleOnStop() {
        visible = false;
        startClock();
    }

    private void startClock() {
        clock.removeCallbacks(onAway);
        leftAt = SystemClock.elapsedRealtime();
        if (whenAway != null) clock.postDelayed(onAway, AWAY_MS);
    }

    /** May it install, may it do so unasked, and does this connection cost money. */
    @PluginMethod
    public void state(PluginCall call) {
        ConnectivityManager network = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        JSObject ret = new JSObject();
        ret.put("canInstall", canInstall());
        ret.put("silent", Build.VERSION.SDK_INT >= Build.VERSION_CODES.S);
        ret.put("metered", network == null || network.isActiveNetworkMetered());
        call.resolve(ret);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
            getActivity().startActivity(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void install(PluginCall call) {
        File apk = cached(call.getString("path"));
        String sha = call.getString("sha256");
        if (apk == null) {
            call.reject("The download is gone.", "missing");
            return;
        }
        if (!canInstall()) {
            call.reject("Not allowed to install.", "permission");
            return;
        }
        waiting = call;
        new Thread(() -> {
            try {
                commit(apk, sha);
            } catch (SecurityException e) {
                fail(e, "corrupt");
            } catch (Exception e) {
                fail(e, "failed");
            }
        }).start();
    }

    /** Remembers a file to install once the app has been left alone for a minute. Without a path, forgets it. */
    @PluginMethod
    public void installWhenAway(PluginCall call) {
        whenAway = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? cached(call.getString("path")) : null;
        whenAwaySha = call.getString("sha256");
        // Asked for on the way out, this can arrive after the door has closed.
        if (!visible) startClock();
        call.resolve();
    }

    private void fail(Exception e, String code) {
        PluginCall call = waiting;
        waiting = null;
        if (call != null) call.reject(e.getMessage(), code);
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls();
    }

    private void commit(File apk, String sha) throws Exception {
        if (sha != null && !sha.equalsIgnoreCase(sha256(apk))) {
            apk.delete();
            throw new SecurityException("The download was damaged.");
        }
        PackageInstaller installer = getContext().getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo old : installer.getMySessions()) installer.abandonSession(old.getSessionId());

        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(getContext().getPackageName());
        params.setSize(apk.length());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);

        int id = installer.createSession(params);
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (InputStream from = new FileInputStream(apk); OutputStream to = session.openWrite("app", 0, apk.length())) {
                copy(from, to);
                session.fsync(to);
            }
            // Android writes the outcome into this intent, so it has to stay open to change.
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0);
            Intent result = new Intent(action).setPackage(getContext().getPackageName());
            session.commit(PendingIntent.getBroadcast(getContext(), id, result, flags).getIntentSender());
        }
    }

    private static Intent askingIntent(Intent result) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return result.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class);
        return result.getParcelableExtra(Intent.EXTRA_INTENT);
    }

    private static String reason(int status) {
        switch (status) {
            case PackageInstaller.STATUS_FAILURE_ABORTED:
                return "cancelled";
            case PackageInstaller.STATUS_FAILURE_CONFLICT:
            case PackageInstaller.STATUS_FAILURE_INCOMPATIBLE:
                return "conflict";
            case PackageInstaller.STATUS_FAILURE_STORAGE:
                return "storage";
            case PackageInstaller.STATUS_FAILURE_BLOCKED:
                return "blocked";
            default:
                return "failed";
        }
    }

    /** A file in the app's own cache, and nowhere else. */
    private File cached(String path) {
        if (path == null) return null;
        try {
            File root = getContext().getCacheDir().getCanonicalFile();
            File file = new File(root, path).getCanonicalFile();
            return file.isFile() && file.getPath().startsWith(root.getPath() + File.separator) ? file : null;
        } catch (IOException e) {
            return null;
        }
    }

    private static String sha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] buffer = new byte[65536];
        try (InputStream in = new FileInputStream(file)) {
            for (int n; (n = in.read(buffer)) > 0; ) digest.update(buffer, 0, n);
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
        return hex.toString();
    }

    private static void copy(InputStream from, OutputStream to) throws IOException {
        byte[] buffer = new byte[65536];
        for (int n; (n = from.read(buffer)) > 0; ) to.write(buffer, 0, n);
    }
}
