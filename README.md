<div align="center">
  <img src="static/icon-light.svg" width="80" height="80" alt="Tractatus logo">

  <h1 align="center">Tractatus</h1>

  <p align="center">
    Publish essays, log the books you read. On the web and Android.
    <br />
    <a href="https://tractatus-opal.vercel.app"><strong>tractatus-opal.vercel.app »</strong></a>
    <br />
    <br />
    <img src="https://img.shields.io/badge/Svelte-5-FF3E00?logo=svelte" alt="Svelte 5">
    <img src="https://img.shields.io/badge/Android-Capacitor-3DDC84?logo=android" alt="Android / Capacitor">
    <img src="https://img.shields.io/badge/Supabase-FF6600?logo=supabase" alt="Supabase">
    <img src="https://img.shields.io/badge/TipTap_Editor-3.35-2196F3" alt="TipTap Editor">
    <img src="https://img.shields.io/badge/version-1.0.0-blue" alt="Version 1.0.0">
  </p>
</div>

---

## What it does

- **Essays.** A rich-text editor that stores markdown: headings, lists, checklists, tables, footnotes, LaTeX, highlighted code, callouts, folded sections, spoilers, and pictures you paste, drop or upload, alone, wide or side by side. The address of a song, a video or a post on a line of its own plays in place; other links can be cards. Type `/` to insert anything, `[[` for a book or an essay, `@` for a reader, drag a paragraph by its grip, or switch to the markdown itself. A cover, cut on the device, stands at the top and in feeds. Tags, a summary, and up to fifty earlier versions to go back to. Drafts save themselves; a published essay changes only when you press Update. Every edit is also kept on the device, and two devices editing the same essay get a choice instead of an overwrite.
- **Books.** Search Open Library, by title, author, ISBN or barcode. Keep a shelf of what to read, your page in what you are reading, a yearly goal, a diary with half-star ratings and reviews, and lists worth sharing. Libraries from Goodreads and StoryGraph can be imported in Settings.
- **Sharing.** Every profile, essay, book, review and list has its own page and its own preview image.
- **Readers.** Follow people, like and comment on essays and reviews, save essays for later, and get notified. Report or block from the “…” menu.
- **Accounts.** A username and a password, no email. A one-time recovery code resets a forgotten password. Everything can be downloaded or deleted from Settings.
- **An API.** Anything you can do with your own library, a script can do with a key from Settings. See [below](#api).
- **Elsewhere.** RSS for every author, search-engine metadata, a sitemap, and pages you have opened stay readable offline.
- **Two layouts.** Top navigation, side rails and tables on a desktop; a tab bar, bottom sheets and a docked editor toolbar on a phone. Tap the eye in the logo to change the theme.

## Setup

Needs Node 22+ and a [Supabase](https://supabase.com) project.

```bash
npm install
cp .env.example .env                       # project URL and publishable key
supabase link --project-ref <your-project>
supabase db push                           # every file in supabase/migrations
npm run dev                                # http://localhost:5173
```

In Supabase, turn **off** Authentication → Email → *Confirm email*: accounts have no real address to confirm. R2 credentials are only needed for uploaded pictures.

To try it without a Supabase project, or without touching yours:

```bash
npm run dev:mock     # the real migrations in an in-memory Postgres; sign in as ada / password
```

## Markdown

Essays are stored as plain markdown, so they mean something elsewhere too. Beyond the usual:

| Written | Is |
| --- | --- |
| `https://open.spotify.com/track/…` alone on a line | The player. Also Apple Music and Podcasts, SoundCloud, Deezer, TIDAL, YouTube, Vimeo, Loom, TikTok, X, Instagram, the Internet Archive, CodePen, Figma, and links to sound and video files |
| `> [!note] Title` | A callout: `note`, `tip`, `important`, `warning`, `caution`. With `[!note]-` it starts folded, with `+` open. `[!toggle]-` is only a fold |
| `\|\|words\|\|` | A spoiler, uncovered when pressed |
| `![](a.jpg){.wide}` | A wide picture; `{.small}` a small one. Two to four on neighbouring lines stand side by side |
| `::: card` … `:::` | A link with its picture |
| `==words==`, `$x^2$`, `[^1]` | Highlight, formula, footnote |

A new player needs an entry in `src/lib/markdown/embeds.ts` and its host in the policy in `svelte.config.js`.

## API

Make a key in Settings, then:

```bash
curl https://tractatus-opal.vercel.app/api/v1/me/diary -H "Authorization: Bearer trt_…"
curl https://tractatus-opal.vercel.app/api/v1/me/diary -H "Authorization: Bearer trt_…" \
  -d '{"book": "Dune", "rating": 4.5}'
```

`/developers` documents every endpoint and runs it; `/api/v1/openapi.json` is the same for tools. Public reads need no key. Most lists also come as `.csv` and essays as `.md`, `?fields=` trims an answer, `/batch` takes up to 20 calls in one request, and `/me/changes` says what is new since a given time.

All of it comes from the table in `src/lib/api/v1.ts`: an entry there, its function allowed in `api_call` in the migrations, and its handler in `src/lib/server/api/handlers.ts` make a new endpoint, documentation included. Keys are stored as hashes, and none can change a password, a username or other keys, or delete the account.

## How it fits together

```
src/
  routes/              pages; +page.ts loads run on the server and in the Android app alike
    api/               the public API (v1), book search proxy, picture uploads, preview images
  lib/
    api/               RPC client, queries, mutations, auth, Open Library
    editor/            Tiptap extensions, and EssaySession, which owns saving
    markdown/          one grammar behind the reader, the editor and the cards
    components/ stores/ native/ server/
  styles/              tokens and base styles; essay typography
supabase/migrations/   the schema, and all rules about who may do what
tests/                 migrations and RPCs against real Postgres, markdown, saving
tests/e2e/             the production build in a browser, desktop and phone
```

- **The database enforces the rules.** Clients call Postgres functions; ownership, validation and rate limits live there.
- **The server never knows who you are.** Sessions stay in the browser, so public pages render the same for everyone and are cached at the edge for 30 seconds. Personal data is fetched after load.
- **Android is the same app** built statically (`CAPACITOR=1`), calling Supabase and Open Library directly. It offers updates from this repository's GitHub releases.

## Deployment

### Web

`master` deploys to Vercel. Set `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY` and the `R2_*` variables there. The public values are compiled in, so changing them needs a new build.

Migrations go first: the client needs `0011_library.sql` and everything before it, API keys need `0013_api.sql`, and covers, link cards and new uploads need `0014_covers.sql`. `0012_cutover.sql` is the exception on an existing database. It removes what the previous client used, so apply it only once the new client is live. `0013` and `0014` do not depend on it. Do not run `supabase db push` before then, because that applies every file.

Point an uptime monitor at `/api/health`. It reads from the database and answers 503 when that fails. Errors from the server and from readers' browsers are JSON lines in the Vercel log, with `"source":"server"` or `"source":"browser"`.

### Moderation

Reports wait in the Supabase SQL editor:

```sql
select * from open_reports;                                      -- newest last, with a copy of what was reported
delete from comments where id = '<target_id>';                   -- or essays, reading_logs, lists
update reports set resolved_at = now() where id = '<id>';
```

To close an account, delete the user under Authentication → Users; everything they made goes with it, except their pictures in R2: one under `avatars/`, and those in their essays under `images/<user id>/`.

### Android APK Release

```bash
./scripts/build-release-apk.fish
```

This runs the full pipeline:
1. Generate Android icon PNGs from SVGs
2. Set up or reuse the release keystore
3. Build static assets with `CAPACITOR=1`
4. Sync with `npx cap sync`
5. Patch the Android version name
6. Assemble the signed release APK

Output: `android/app/build/outputs/apk/release/tractatus-v1.0.0.apk`

## Scripts

| Script | |
|--------|---|
| `npm run dev` | Dev server, reachable on the LAN |
| `npm run dev:mock` | The same against a throwaway local backend |
| `npm test` | Database, markdown and saving tests |
| `npm run test:e2e` | Browser tests against the mock backend. Uses the installed Chrome |
| `npm run check` | Types and Svelte diagnostics |
| `npm run build` | Web build |
| `npm run cap:sync` | Android web assets, copied into `android/` |
| `npm run build:apk:release` | Signed APK |

## Made by

<a href="https://github.com/Kono-o"><img src="static/maker.webp" width="64" height="64" alt=""></a>

**Arya**, [@Kono-o](https://github.com/Kono-o). Something wrong, or missing? [Open an issue](https://github.com/Kono-o/tractatus/issues).
