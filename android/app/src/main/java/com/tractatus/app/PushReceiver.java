package com.tractatus.app;

import android.app.Notification;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.drawable.Drawable;
import android.graphics.Paint;
import android.graphics.Shader;
import android.net.Uri;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import android.util.LruCache;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationChannelCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import androidx.core.graphics.drawable.IconCompat;

import org.json.JSONException;
import org.json.JSONObject;
import org.unifiedpush.android.connector.FailedReason;
import org.unifiedpush.android.connector.MessagingReceiver;
import org.unifiedpush.android.connector.data.PublicKeySet;
import org.unifiedpush.android.connector.data.PushEndpoint;
import org.unifiedpush.android.connector.data.PushMessage;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * Hears what the website sends, also while the app is closed or in the background, and shows it. What
 * is in it: `News` in src/lib/push.ts.
 *
 * The library would rather hand it to a service. That runs after Android has been told that all is
 * done, and an app in the background may be frozen from then on, with the notification still to come.
 */
public class PushReceiver extends MessagingReceiver {

    static final String ENDPOINT = "endpoint";
    /** The tag tells them apart. */
    static final int ID = 1;
    private static final int FACE_PX = 192;
    private static final int FACE_MAX_BYTES = 8_000_000;
    /** Nothing that has to wait for the network goes in here, or what comes next would wait with it. */
    private static final ExecutorService WORK = Executors.newSingleThreadExecutor();
    private static final ExecutorService FACES = Executors.newSingleThreadExecutor();
    /** How long Android is kept from freezing the app for a face. It does not give out the next message until then. */
    private static final long FACE_PATIENCE_MS = 1500;
    private static final LruCache<String, Bitmap> faces = new LruCache<>(24);

    static SharedPreferences kept(Context context) {
        return context.getSharedPreferences("push", Context.MODE_PRIVATE);
    }

    /** What people can turn off one by one in the phone's settings. */
    static void makeChannels(Context context) {
        NotificationManagerCompat.from(context).createNotificationChannelsCompat(Arrays.asList(
            channel("messages", "Messages", NotificationManagerCompat.IMPORTANCE_HIGH),
            channel("comments", "Comments and mentions", NotificationManagerCompat.IMPORTANCE_HIGH),
            channel("people", "Likes and followers", NotificationManagerCompat.IMPORTANCE_DEFAULT),
            channel("essays", "New essays", NotificationManagerCompat.IMPORTANCE_DEFAULT),
            channel("year", "Your year", NotificationManagerCompat.IMPORTANCE_DEFAULT)
        ));
    }

    private static NotificationChannelCompat channel(String id, String name, int importance) {
        return new NotificationChannelCompat.Builder(id, importance).setName(name).build();
    }

    @Override
    public void onReceive(@NonNull Context context, @NonNull Intent intent) {
        PendingResult result = goAsync();
        WORK.execute(() -> {
            try {
                super.onReceive(context, intent);
            } catch (RuntimeException e) {
                Log.e("Push", "Failed", e);
            } finally {
                result.finish();
            }
        });
    }

    @Override
    public void onNewEndpoint(@NonNull Context context, @NonNull PushEndpoint endpoint, @NonNull String instance) {
        PublicKeySet keys = endpoint.getPubKeySet();
        if (keys == null) return;
        // While the app is closed it waits here, and the app asks again when it opens.
        kept(context).edit().putString(ENDPOINT, endpoint.getUrl()).apply();
        PushPlugin.found(endpoint.getUrl(), keys.getPubKey(), keys.getAuth());
    }

    @Override
    public void onRegistrationFailed(@NonNull Context context, @NonNull FailedReason reason, @NonNull String instance) {
        PushPlugin.refused(reason == FailedReason.NETWORK);
    }

    @Override
    public void onUnregistered(@NonNull Context context, @NonNull String instance) {
        kept(context).edit().remove(ENDPOINT).apply();
    }

    @Override
    public void onMessage(@NonNull Context context, @NonNull PushMessage message, @NonNull String instance) {
        // Only the website can have encrypted it for this phone.
        if (!message.getDecrypted()) return;
        try {
            JSONObject news = new JSONObject(new String(message.getContent(), StandardCharsets.UTF_8));
            if (PushPlugin.inFront && PushPlugin.news(news)) return;
            show(context.getApplicationContext(), news);
        } catch (JSONException e) {
            Log.w("Push", "Unreadable", e);
        }
    }

    private static void show(Context context, JSONObject news) {
        makeChannels(context);
        String tag = news.optString("tag");
        String address = news.optString("face");
        NotificationCompat.MessagingStyle talk = "messages".equals(news.optString("channel")) ? talkOf(context, tag) : null;
        long now = System.currentTimeMillis();
        Bitmap known = faces.get(address);
        // At once, and with the face when that has come. It may never come, and nobody should miss it over that.
        post(context, tag, build(context, news, talk, known, now, false));
        if (!"messages".equals(news.optString("channel"))) return;
        if (known != null || address.isEmpty()) return;
        Future<Bitmap> coming = FACES.submit(() -> {
            Bitmap face = faceAt(address);
            if (face != null) faces.put(address, face);
            return face;
        });
        try {
            Bitmap face = coming.get(FACE_PATIENCE_MS, TimeUnit.MILLISECONDS);
            // Pressed or swiped away in the meantime, it stays away.
            if (face != null && find(context, tag) != null) post(context, tag, build(context, news, talk, face, now, true));
        } catch (InterruptedException | ExecutionException | TimeoutException e) {
            // The next one from them has it.
        }
    }

    private static void post(Context context, String tag, Notification notification) {
        try {
            NotificationManagerCompat.from(context).notify(tag, ID, notification);
        } catch (SecurityException e) {
            // They have taken the permission back.
        }
    }

    private static Notification build(Context context, JSONObject news, NotificationCompat.MessagingStyle before, Bitmap face, long now, boolean quietly) {
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(context.getPackageName() + ":/" + news.optString("path", "/")), context, HomeActivity.class);
        String tag = news.optString("tag");
        int launcher = Icons.launcher(context);
        String name = context.getResources().getResourceEntryName(launcher);
        boolean openEye = name.startsWith("ic_launcher_open_");
        NotificationCompat.Builder one = new NotificationCompat.Builder(context, news.optString("channel", "people"))
            .setSmallIcon(openEye ? R.drawable.ic_push : R.drawable.ic_push_shut)
            .setContentTitle(news.optString("title"))
            .setContentText(news.optString("body"))
            .setWhen(now)
            .setShowWhen(true)
            .setAutoCancel(true)
            .setOnlyAlertOnce(quietly)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(PendingIntent.getActivity(context, tag.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        // Android masks the small icon to a single colour. Keep the full artwork beside the text.
        Drawable art = context.getDrawable(launcher);
        Bitmap custom = Icons.artwork(context, name);
        if (custom != null) one.setLargeIcon(custom);
        else if (art != null) {
            Bitmap icon = Bitmap.createBitmap(FACE_PX, FACE_PX, Bitmap.Config.ARGB_8888);
            art.setBounds(0, 0, FACE_PX, FACE_PX);
            art.draw(new Canvas(icon));
            one.setLargeIcon(icon);
        }
        if (!"messages".equals(news.optString("channel"))) {
            return one.setCategory(NotificationCompat.CATEGORY_SOCIAL)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(news.optString("body"))).build();
        }
        Person.Builder who = new Person.Builder().setName(news.optString("who")).setKey(news.optString("who"));
        if (face != null) who.setIcon(IconCompat.createWithBitmap(face));
        NotificationCompat.MessagingStyle talk = new NotificationCompat.MessagingStyle(new Person.Builder().setName("You").build());
        if (before != null) for (NotificationCompat.MessagingStyle.Message said : before.getMessages()) talk.addMessage(said);
        talk.addMessage(news.optString("said"), now, who.build());
        String room = news.optString("room");
        if (!room.isEmpty()) talk.setConversationTitle(room).setGroupConversation(true);
        return one.setCategory(NotificationCompat.CATEGORY_MESSAGE).setStyle(talk).build();
    }

    private static StatusBarNotification find(Context context, String tag) {
        for (StatusBarNotification one : NotificationManagerCompat.from(context).getActiveNotifications()) {
            if (tag.equals(one.getTag())) return one;
        }
        return null;
    }

    /** What is on the screen already from this conversation. */
    private static NotificationCompat.MessagingStyle talkOf(Context context, String tag) {
        StatusBarNotification shown = find(context, tag);
        return shown == null ? null : NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(shown.getNotification());
    }

    /** Round, as faces are in the app. */
    private static Bitmap faceAt(String address) {
        if (!address.startsWith("https://")) return null;
        HttpURLConnection line = null;
        try {
            line = (HttpURLConnection) new URL(address).openConnection();
            line.setConnectTimeout(4000);
            line.setReadTimeout(4000);
            if (line.getContentLength() > FACE_MAX_BYTES) return null;
            Bitmap picture;
            try (InputStream in = line.getInputStream()) {
                picture = BitmapFactory.decodeStream(in);
            }
            if (picture == null) return null;
            int side = Math.min(picture.getWidth(), picture.getHeight());
            Bitmap round = Bitmap.createBitmap(FACE_PX, FACE_PX, Bitmap.Config.ARGB_8888);
            Matrix fit = new Matrix();
            fit.setTranslate(-(picture.getWidth() - side) / 2f, -(picture.getHeight() - side) / 2f);
            fit.postScale((float) FACE_PX / side, (float) FACE_PX / side);
            BitmapShader shader = new BitmapShader(picture, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
            shader.setLocalMatrix(fit);
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
            paint.setShader(shader);
            new Canvas(round).drawCircle(FACE_PX / 2f, FACE_PX / 2f, FACE_PX / 2f, paint);
            return round;
        } catch (Exception | OutOfMemoryError e) {
            return null;
        } finally {
            if (line != null) line.disconnect();
        }
    }
}
