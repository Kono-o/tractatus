# Deploying

## Supabase

```bash
cp .env.example .env                        # the project’s URL and publishable key
supabase link --project-ref <your-project>
supabase db push                            # every file in supabase/migrations
```

Under Authentication → Email, turn *Confirm email* **off**. Accounts have no real address to confirm.

Under Authentication → Multi-Factor, *TOTP (App Authenticator)* has to be **enabled**, which it is in a new project. `0018_second_factor.sql` makes the database check for it. Afterwards `authenticator` should have the setting `pgrst.db_pre_request`, and a call to the API should still answer.

> [!WARNING]
> `supabase db push` is for a new project. A database that served the app before December 2026 must leave out `0012_cutover.sql` until nobody uses that client any more, because it removes what it needs. Nothing later depends on it.

Migrations go before the code that needs them.

## The website

`master` deploys to Vercel. Set `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` there. They are compiled in, so changing them takes a new build.

The `R2_*` variables, for a Cloudflare R2 bucket, are only needed for uploading pictures.

### Notifications

They need two more variables, which only the server sees:

```bash
node -p "crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }).d"   # VAPID_PRIVATE_KEY
openssl rand -hex 32                                                                                        # PUSH_SECRET
```

Then tell the database where to send them, in the SQL editor:

```sql
insert into push_target (url, token) values ('https://<your site>/api/push', '<PUSH_SECRET>')
on conflict (one) do update set url = excluded.url, token = excluded.token;
```

`0021_push.sql` turns on `pg_net`, and `pg_cron` for the first of January. `select status_code, content from net._http_response order by id desc limit 5` has the last answers. With another `VAPID_PRIVATE_KEY`, every device has to come back once before it hears anything again.

Point a monitor at `/api/health`. It reads from the database, and answers 503 when it cannot. Errors from the server and from readers’ browsers are lines of JSON in the Vercel log, marked `"source":"server"` or `"source":"browser"`.

## Android

```bash
npm run build:apk:release
```

This draws the icons, finds or makes the signing key, builds the app and signs it. It needs fish, a JDK and the Android SDK, and leaves `tractatus-v<version>.apk` in `android/app/build/outputs/apk/release/`.

> [!IMPORTANT]
> The first run makes a key in `scripts/android-signing/`, which git ignores. Back it up. Android will not update an app that was signed with a different one, and links to the website only open in an app whose key is in `static/.well-known/assetlinks.json`.

Attach the APK to a GitHub release tagged `v<version>`, and installed apps update themselves. Raise `version` in `package.json`, and `versionName` and `versionCode` in `android/app/build.gradle`, first.

Phones look for a newer release when the app starts, and again when someone comes back to it after six hours. On Wi-Fi the APK is downloaded before the update is offered. The release notes are shown in the app, so write them for readers. Android asks once whether Tractatus may install apps; from Android 12 on, an update can then go in by itself after the app has been in the background for a minute. A draft or a pre-release is never offered.

On the website, `/app` leads people to the newest release. It asks GitHub every ten minutes at most, so a new version shows there by itself.

## Moderation

Reports wait in the SQL editor:

```sql
select * from open_reports;                                 -- newest last, with a copy of what was reported
delete from comments where id = '<target_id>';              -- or essays, reading_logs, lists
update reports set resolved_at = now() where id = '<id>';
```

To close an account, delete the user under Authentication → Users. Everything they made goes with it except their pictures in R2: one under `avatars/`, and those in their essays under `images/<user id>/`.
