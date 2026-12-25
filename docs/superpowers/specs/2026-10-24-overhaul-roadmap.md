# Tractatus overhaul — roadmap and P1 foundation spec

Date: 2026-10-24
Status: approved by owner ("do whatever you want to get to where I asked, don't ask me, don't stop until it's done and committed")

## Goal

Tractatus is a letterboxd + Medium hybrid oriented around reading and writing. It works,
but has no layer boundaries: the browser talks to Postgres directly with the anon key, the
server never knows who the user is, the front page is one 3,386-line component holding ~80
`$state` values, and styling is 4,256 lines of CSS with 93 hardcoded hex colours and ten
separate button systems.

The target is the same feature set, polished: correct URLs and states, no data loss, a real
design system, an editor that is pleasant on desktop and Android, and per-essay procedural
thumbnails that actually appear in link previews. No new social features — no likes,
reposts or comments inside essays or reviews.

## Diagnosis (verified, not inferred)

| Finding | Evidence |
| --- | --- |
| Essay bodies destroyed by the editor round trip | 4 production essays have empty content, incl. "Temporary Rich Text Engine Tester" updated `2026-07-16 17:29`, the day `eecfe07 "new rich text editor"` landed. Content is Markdown; Tiptap holds an HTML doc; `htmlToMd` runs turndown on `getHTML()` every keystroke. |
| Autosave silently drops the final edits | Guard at the save entry returns instead of rescheduling; `saveError` is assigned at 4 sites and rendered at none; the header chip keeps showing "Saved"; the editor unmounts on navigation without flushing. |
| OAuth sign-in is dead on web | `getOAuthRedirectUrl()` returns `/auth/callback`; that route does not exist. |
| Every URL returns HTTP 200 | `/zzz-does-not-exist` renders the profile page titled "User". No `+error.svelte`, no `notFound()`. |
| Working thumbnails are shadowed | `/api/og/<user>/<slug>` returns a real 1200x630 PNG in 2.05s, but `+layout.svelte` emits `og:title`/`og:image` *before* the page's own tags, so crawlers take the site default. |
| Profile thumbnails always 404 | `/api/og/[username]` queries a `profiles` table that does not exist (it is `usernames`). Confirmed 404 in production. |
| Thumbnails cache-bust incorrectly | Responses send `public, immutable, max-age=31536000` on a versionless URL, so editing an essay freezes its preview permanently. |
| Repo cannot reproduce production schema | `reading_logs`/`reading_list` appear in no migration; `essays.is_published` exists in prod but not in `setup.sql`; prod unique key is `(user_id, slug)` while `setup.sql` declares a global unique `slug`; `getPublicEssayBySlug()` assumes global uniqueness and can return another author's essay. |
| Search filter is injectable | PostgREST `.or()` is built by interpolating the query after escaping `\ % _` but not the comma that separates filters. |
| Client-side rate limiting is theatre | Two in-memory `Map`s per browser. `isUsernameAvailable` returns `false` when rate limited, so a fast typist is told their free username is taken. |
| Live XSS | Open Library descriptions pass through `marked` into `{@html}` with no DOMPurify (`DiaryPanel.svelte:595` -> `:1274`). |
| Sign-out leaks the previous user | The shelf singleton and the diary module-scope search cache are never reset. |
| Book overlay only works sometimes | Invoked through a module-level function pointer that is registered only while `DiaryPanel` is mounted; tapping a book in a review on a profile page is a silent no-op. |
| Delete-account cannot work | UI has a hold-to-confirm gesture with 4 dedicated `@keyframes`; the `delete_own_account` RPC does not exist. |
| Capacitor bundle has no route data | Static build output is `index.html` only. Public profile and essay pages survive solely because each page re-implements its own client-side fetch. |
| Mobile keyboard covers the editor | `@capacitor/keyboard` installed, only the iOS-only accessory-bar call made; shell is `h-dvh overflow-hidden`. |
| Tailwind `dark:` is non-functional | No `@custom-variant dark`; markup uses `text-zinc-*` utilities that are unreadable in one of the two themes. |
| Reading prose is not the intended typeface | Body prose resolves to Georgia; the loaded serif faces reach text through 14 ad-hoc uses. Two unused fonts (Oxanium, Space Mono) are preloaded on every boot. |
| Popup menus are clipped | `.re-dropdown__menu` at `z-index: 200` sits inside an `overflow: hidden` scroller, so it is clipped regardless of the value. |
| Accessibility floor is low | 49 tap targets under Android's 48dp; 9 `outline: none` rules leave keyboard focus nearly invisible; one `prefers-reduced-motion` block against 13 keyframes; app-wide `select-none` undone only by `!important` on two prose classes, not the editor. |

Baseline: `npm run build` succeeds; `svelte-check` reports 30 errors and 59 warnings in 11
files. No eslint, no prettier, no tests.

## Decisions

- **Data access: hybrid, one repository, two transports.** A shared query module is the
  single definition per read. Server loads are an enhancement path for fast first paint and
  crawlability on Vercel; the client path is the source of truth so the static Capacitor
  bundle and all SPA navigation keep working. Mutations go through `+server.ts` endpoints so
  validation, ownership and rate limiting exist server-side. Realtime stays client-side.
- **`(user_id, slug)` stays** as the uniqueness rule; per-user slugs is the correct semantic.
  Global-slug lookup is deleted rather than fixed.
- **Migrations are the source of truth.** A baseline migration reproduces current production,
  then deliberate changes layer on top. `setup.sql` stops being a second, divergent definition.
- **Rate limiting lives in Postgres** (token-bucket RPC) — durable, no new infra on free tier,
  works for web and APK alike.
- **Production is touched only through validated migrations**, with a data and DDL backup taken
  first (`supabase/.backups/`, untracked).
- **Owner's rolled-back table support stays rolled back** — it is treated as intent, not as work
  to restore.

## Phases

Each phase lands as its own commit series and must leave `svelte-check` no worse than it found it.

### P1 — Foundation spine (this spec)
Schema, routing, auth, repository, mutation endpoints, save triage, meta and the security fixes.
No visual redesign.

### P2 — Design system and app shell
`@theme` tokens for colour, radius, space, type scale, motion, elevation and z-index;
`@custom-variant dark` and a real theme mechanism replacing the `logoEyeOpen` inversion;
type scale wired to the serifs already installed; motion vocabulary with reduced-motion
coverage; primitives (Button, IconButton, Card, portal Overlay with scroll lock, focus trap,
Escape and background `inert`, Field, SegmentedControl, Toast, Skeleton, blur-up image,
Avatar, EmptyState, ErrorState); app shell and navigation per breakpoint; 48dp targets;
focus-visible ring; safe-area and a Capacitor keyboard hook; deletion of the dead CSS and the
duplicate-selector conflicts.

### P3 — Writing experience
Editor paradigm, lossless serialisation, autosave state machine with visible failure,
drafts, conflict handling, mobile keyboard and toolbar.

### P4 — Discovery surfaces
Front page using the desktop estate, book search, unified essay/book search with a
discoverable mode split, book info page.

### P5 — Personal surfaces
My shelf, my profile, other users' profiles; panels and menus relocated by function.

### P6 — Essay endpoints and procedural thumbnails
Per-essay thumbnail design, deterministic variants, build-time font loading, correct meta,
and thumbnails used inside the app's own feed cards.

## P1 design

### 1. Schema — five migrations, split by deploy risk

`0001_baseline` reproduces live DDL: `usernames`, `essays`, `reading_logs`, `reading_list`,
their functions, triggers, policies, FKs and indexes exactly as they stood on 2026-10-24, so
`db reset` matches production. It is idempotent — a no-op on the live project, a full
definition on a fresh one.

The rest is split by whether the deployed client can survive it, because production runs the
old build until the new one ships. Each point below was tested against a staging clone before
being placed on one side of the line or the other:

- **0002–0004 are additive** and deployable while the old client keeps running: derived
  columns, functions, RPCs, policies, indexes, and the realtime publication fix.
- **0012 (written as 0005) is the cutover** and is applied only after the new client is live: dropping
  `essays.is_published` breaks the deployed autosave, and canonicalising `book_id` breaks the
  deployed shelf/log joins, so both are deferred.
- Converting `read_date`, `start_date`, `end_date` from `text` to `date` does *not* break the
  old client, so it happens in **0004**, before the RPCs that write real `date` values. INSERT
  does not coerce text→date into a target column, so the conversion must land in the same
  migration as the functions that depend on it.
- Add trigger-maintained `excerpt`, `word_count` and a stored `search_vector`
  (`setweight` title A / body B, GIN-indexed) so a feed query never ships a body and search is
  `websearch_to_tsquery` instead of interpolated `.or()` filters.
- Add the missing `reading_logs (user_id, end_date desc)` and `essays (is_public, published_at
  desc)` indexes.
- Reserve usernames that shadow a route (`search`, `shelf`, `diary`, `write`, `settings`,
  `api`, `book`, …) with a CHECK, and rewrite `rename_username` to update in place so the
  avatar seed/url pair survives a rename.
- Collapse the 21 accumulated policies to one per command per table.
- **Read RPCs (0003)** are `SECURITY INVOKER`, under RLS, all returning `jsonb` — a
  `returns table(...)` RPC is pinned into the PostgREST schema cache and any later column
  change requires a manual `reload`. Search falls back to escaped `ilike` when
  `numnode(websearch_to_tsquery(...)) = 0`, because the English stemmer drops a stopword-only
  query to an empty tsquery and `search_logs('the')` otherwise returns nothing.
- **Mutation RPCs (0004)** are `SECURITY DEFINER`, re-assert `user_id = auth.uid()`, and return
  `{ok, error, …}` envelopes rather than raising, so a client can distinguish `conflict` from
  `rate_limited` from `not_found`. `save_essay` carries an `expectedRev` optimistic-lock field
  and returns the server's current copy on conflict — that is the input to the save triage in
  §5. `consume_bucket` is deliberately *not* granted to `anon`/`authenticated`: a callable
  limiter is a button that lets a user lock themselves out of their own writes.
- **0012** also converts `book_id` to the canonical `OL…W` form (after `normalize_book_id`
  matched writes dedupe both shapes), adds `reading_logs (user_id, book_id)` unique, and
  revokes `insert/update/delete` on all four data tables from `anon`/`authenticated`, leaving
  `select` so the invoker read RPCs keep working. Every read and write path in 0003/0004
  normalises book ids, so one client build is correct on both sides of the cutover.

`supabase/migrations/2026*.sql` — the nine exploratory June files — are deleted. 0001
supersedes them, they carry no DDL the baseline lacks, and `20260625000001_add_log_dates` and
`20260626000001_add_reread` use bare `ADD COLUMN`, so they abort a fresh `db reset` chain.
Their versions are removed from the remote history with `supabase migration repair --status
reverted`; leaving them recorded while absent locally makes `db push` refuse to run.

Validation without Docker (no `supabase start` is possible here): apply all five migrations
and run ~40 functional assertions against production inside a single `begin … rollback`, as
the real owner via `set local role authenticated` + `request.jwt.claims`, through the
Management API SQL runner. Destructive paths (`delete_own_account`) are never executed even
when rolled back. This found four real defects before deploy: a repetition-count bound in the
HTML-strip regex, an unchanged-return-type `create or replace`, `slugify('')` silently
overwriting a slug with `"untitled"`, and the stopword search hole above.

**Deploy state.** 0001–0004 are applied to production and recorded in
`supabase_migrations.schema_migrations`; the nine June versions are recorded `reverted`.
Verified live after deploy: 11 RPCs present, `reading_logs.start_date` is `date`, policies down
from 21 to 13, `reading_logs` in the realtime publication, `essays.search_vector` populated, and
both an old-client direct table select and `rpc/get_feed` return 200 — so the deployed build is
unaffected. **0012 stays unapplied until the new client ships.**

### 2. Repository boundary

`db.ts` (1,192 lines) becomes `lib/api/`: `schema.ts` types, `queries/*` one definition per
read used by both transports, `mutations/*` against `/api/*`, `auth.svelte.ts` as the single
session store. The 21 direct `db.*` and 13 `supabase.*` call sites in the front page are
retired with the route split.

### 3. Routes

`/` feed, `/shelf`, `/diary`, `/search`, `/@[username]`, `/@[username]/[slug]`,
`/book/[olid]`, `/write/[id]`, `/settings`, `/auth/callback`.

`/book/[olid]` replaces the module function-pointer bus, so books open from anywhere and the
back button closes them. `+layout.server.ts` establishes a cookie session, `event.locals.user`
and typed `PageData`, so `/settings` and `/write` redirect instead of merely hiding. Static
segments rank above `[username]`, so route names cannot be shadowed. Real `+error.svelte`
and `notFound()` replace the site-wide soft-200.

### 4. Mutations and abuse

`/api/essays` (create/update/publish/delete), `/api/logs`, `/api/shelf`. Ownership, size, word
count and slug validity enforced server-side. `updated_at` becomes an optimistic-concurrency
precondition, so a second tab receives `409` rather than silently clobbering.

### 5. Save triage

Trailing-edge autosave always fires; flush on `pagehide`, `visibilitychange` and unmount;
local draft keyed by essay id (localStorage on web, Capacitor Preferences on native), cleared
only on confirmed save; save status exposed as state so P2 can bind a visible failure.

### 6. Meta and security

Layout stops emitting page-level `og:*`/`twitter:*`/`<title>`; each route owns its meta.
Profile OG points at `usernames`. `og.ts` bundles its woff2 instead of fetching Google Fonts
per request. OG URLs carry `?v=<updated_at>` so immutable caching stays correct. The Open
Library XSS is sanitised. Sign-out resets the shelf singleton and diary cache. Avatar uploads
get magic-byte sniffing rather than trusting the client-supplied MIME type.

### Acceptance

- `svelte-check` at zero errors and zero warnings.
- eslint, prettier and vitest installed, with tests for date parsing, slug handling,
  serialisation round trip, and each new RPC.
- Every migration dry-run against a throwaway branch and diffed before touching production.
- Manual matrix: logged out, logged in, APK cold start, offline save, deep link to a book and
  an essay, sign-out then sign-in as another user, OAuth completion.

### Explicitly out of scope for P1

Visual redesign, CSP hardening, end-to-end browser tests, thumbnail design, editor paradigm.
