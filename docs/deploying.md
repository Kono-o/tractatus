# Deploying

## Supabase

```bash
cp .env.example .env                        # the project’s URL and publishable key
supabase link --project-ref <your-project>
supabase db push                            # every file in supabase/migrations
```

Under Authentication → Email, turn *Confirm email* **off**. Accounts have no real address to confirm.

> [!WARNING]
> `supabase db push` is for a new project. A database that served the app before December 2026 must leave out `0012_cutover.sql` until nobody uses that client any more, because it removes what it needs. Nothing later depends on it.

Migrations go before the code that needs them.

## The website

`master` deploys to Vercel. Set `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` there. They are compiled in, so changing them takes a new build.

The `R2_*` variables, for a Cloudflare R2 bucket, are only needed for uploading pictures.

Point a monitor at `/api/health`. It reads from the database, and answers 503 when it cannot. Errors from the server and from readers’ browsers are lines of JSON in the Vercel log, marked `"source":"server"` or `"source":"browser"`.

## Android

```bash
npm run build:apk:release
```

This draws the icons, finds or makes the signing key, builds the app and signs it. It needs fish, ImageMagick, a JDK and the Android SDK, and leaves `tractatus-v<version>.apk` in `android/app/build/outputs/apk/release/`.

> [!IMPORTANT]
> The first run makes a key in `scripts/android-signing/`, which git ignores. Back it up. Android will not update an app that was signed with a different one.

Attach the APK to a GitHub release, and installed apps will offer it.

## Moderation

Reports wait in the SQL editor:

```sql
select * from open_reports;                                 -- newest last, with a copy of what was reported
delete from comments where id = '<target_id>';              -- or essays, reading_logs, lists
update reports set resolved_at = now() where id = '<id>';
```

To close an account, delete the user under Authentication → Users. Everything they made goes with it except their pictures in R2: one under `avatars/`, and those in their essays under `images/<user id>/`.
