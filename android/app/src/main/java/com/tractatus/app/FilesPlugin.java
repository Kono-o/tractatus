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

import java.io.OutputStream;

/**
 * Saves a file where the reader says. The phone's own window asks for the place, so the app needs no
 * permission for it, and the file is theirs even after the app is gone.
 */
@CapacitorPlugin(name = "Files")
public class FilesPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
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

    @ActivityCallback
    private void chosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri place = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (place == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        new Thread(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(place, "wt")) {
                out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
                call.resolve(new JSObject().put("saved", true));
            } catch (Exception e) {
                call.reject("The file could not be written there.");
            }
        }).start();
    }
}
