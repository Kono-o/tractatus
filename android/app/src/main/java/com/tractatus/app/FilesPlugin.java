package com.tractatus.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Saves a file where the reader says. The phone's own window asks for the place, so the app needs no
 * permission for it, and the file is theirs even after the app is gone.
 */
@CapacitorPlugin(name = "Files")
public class FilesPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        // It waits in a file. Android keeps the call itself while the window is open, in case the app is
        // cleared away behind it, and closes an app that asks it to keep much.
        try (FileOutputStream out = new FileOutputStream(waiting())) {
            out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
        } catch (IOException | IllegalArgumentException e) {
            call.reject("There is no room for the file.");
            return;
        }
        call.getData().remove("data");
        Intent ask = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "application/octet-stream"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "tractatus"));
        try {
            startActivityForResult(call, ask, "chosen");
        } catch (RuntimeException e) {
            call.reject("This phone has no way to choose where a file goes.");
        }
    }

    private File waiting() {
        return new File(getContext().getCacheDir(), "waiting-to-be-saved");
    }

    @ActivityCallback
    private void chosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri place = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (place == null) {
            waiting().delete();
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        new Thread(() -> {
            try (InputStream in = new FileInputStream(waiting()); OutputStream out = getContext().getContentResolver().openOutputStream(place, "wt")) {
                byte[] some = new byte[1 << 16];
                for (int n; (n = in.read(some)) > 0; ) out.write(some, 0, n);
            } catch (IOException | RuntimeException e) {
                call.reject("The file could not be written there.");
                return;
            } finally {
                waiting().delete();
            }
            call.resolve(new JSObject().put("saved", true));
        }).start();
    }
}
