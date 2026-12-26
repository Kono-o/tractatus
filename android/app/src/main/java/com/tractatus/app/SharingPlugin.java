package com.tractatus.app;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.provider.Telephony;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Sends words or a picture to another app. A web view has no way to do this on its own. */
@CapacitorPlugin(name = "Sharing")
public class SharingPlugin extends Plugin {

    /** Stands for whichever app has the messages. */
    private static final String SMS = "sms";

    @PluginMethod
    public void apps(PluginCall call) throws JSONException {
        List<String> among = call.getArray("among", new JSArray()).toList();
        call.resolve(new JSObject().put("words", taking("text/plain", among)).put("pictures", taking("image/jpeg", among)));
    }

    private JSArray taking(String type, List<String> among) {
        Set<String> here = new HashSet<>();
        for (ResolveInfo found : getContext().getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_SEND).setType(type), 0))
            here.add(found.activityInfo.packageName);
        JSArray able = new JSArray();
        for (String app : among) if (here.contains(name(app))) able.put(app);
        return able;
    }

    private String name(String app) {
        return SMS.equals(app) ? Telephony.Sms.getDefaultSmsPackage(getContext()) : app;
    }

    @PluginMethod
    public void send(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain");
        String app = call.getString("app");
        String picture = call.getString("picture");
        if (call.hasOption("text")) send.putExtra(Intent.EXTRA_TEXT, call.getString("text"));
        if (call.hasOption("title")) send.putExtra(Intent.EXTRA_SUBJECT, call.getString("title")).putExtra(Intent.EXTRA_TITLE, call.getString("title"));
        try {
            if (picture != null) {
                Uri file = keep(picture);
                send.setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, file).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                // Whoever is chosen may read the file only because it is named here as well.
                send.setClipData(ClipData.newRawUri(null, file));
            }
            getActivity().startActivity(app == null ? Intent.createChooser(send, null) : send.setPackage(name(app)));
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("That app did not take it.");
        }
    }

    @PluginMethod
    public void copy(PluginCall call) {
        try {
            Uri file = keep(call.getString("picture", ""));
            ((ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newUri(getContext().getContentResolver(), "Tractatus", file));
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("The picture could not be copied.");
        }
    }

    /** Others read it after this app has let go of it, so it lies in a file. Only the last one is kept. */
    private Uri keep(String picture) throws IOException {
        File folder = new File(getContext().getCacheDir(), "shared");
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException();
        File[] old = folder.listFiles();
        if (old != null) for (File file : old) file.delete();
        File file = new File(folder, "tractatus-" + System.currentTimeMillis() + ".jpg");
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(Base64.decode(picture, Base64.DEFAULT));
        }
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
    }
}
