# How it is built

```
src/
  routes/              pages; their loads run on the server and in the Android app alike
    api/               the public API (v1), book search, picture uploads, link previews
  lib/
    api/               the database client, sign-in, Open Library
    editor/            Tiptap extensions, and EssaySession, which owns saving
    markdown/          one grammar behind the reader, the editor, the feeds and the cards
    server/            what only the server needs: the API, RSS, share images
    components/        what pages are made of
  styles/              tokens and base styles; how essays are set
supabase/migrations/   the schema, and every rule about who may do what
tests/                 the database, markdown and saving
tests/e2e/             the built app in a browser, on a desktop and a phone
```

## The database keeps the rules

Clients call Postgres functions and never touch tables. Ownership, validation and rate limits live in those functions, so the website, the Android app and the API obey the same ones. Each answers `{ "ok": true, … }`, or `{ "ok": false, "error", "message" }` with words fit to show.

An address belongs to one thing for good. An essay gets one when it is first published, short and out of its title, unless its author chose it. The addresses it had before and the names its author used before still lead to it, and are never given to anything else.

## Messages

A conversation is between two or a group of up to 32. Somebody who is not followed asks first, and until they are accepted nothing they send loads a picture or a link. Who may ask is up to the reader. All of it is in `0019_messages.sql`, and API keys have no way to it.

What is sent with a message looks like the picture that goes with a link to it: `Still.svelte` lays the thing on paper in its own colours, `Sent.svelte` puts the words below, and `stores/hues.svelte.ts` knows the colours. `RefCard.svelte` is the same in one row, for comments and for what is not sent yet.

A message that is unsent is gone for everybody. The row stays, without its words, only so that a conversation that is open somewhere hears of it. A like on a message touches its `changed_at`, which is how it reaches the others, and it is not in the list of notifications.

There is no socket. `stores/chats.svelte.ts` asks for what is new, every few seconds in an open conversation and less often elsewhere, and not at all while the page is hidden. Messages are kept as they were written, like everything else in the database. They are not encrypted between the two ends, and the privacy page says so.

## What refers to what

A comment or a message can carry up to four references: an essay, a review, a list, a book, a reader, another comment, or a link to elsewhere. An essay or a review can come with a passage of it. Only the kind and the id are stored. What they show is looked up when they are read, by `ref_json`, so a renamed essay has its new title and one that was taken back is only said to be gone. `refs.ts` turns addresses into references and back, and `RefCard.svelte` draws them.

An essay has no such list. A reference in it is a card in its markdown, a link to one of our own addresses. `#q=` at the end of one is a passage, which is found and marked on the page it leads to.

Whoever is named with an @, in an essay or under one, is told once. So is the author of what was linked to or quoted.

## Pages are made without knowing who asked

The session is kept in the browser, and sent only with the few requests that need it, such as a picture upload. Public pages come out the same for everyone and are kept at the edge for 30 seconds; anything personal is fetched after the page has loaded.

Settings lists every device the reader is signed in on, from `my_sessions`. Ending one deletes its session, so it is not given another token. The one it has works until it runs out, which takes up to an hour.

A reader can add an authenticator app under Settings. From then on a password gives only half a session, one whose token says `aal1`, and the database takes nothing from it: `before_request` runs ahead of every API call and refuses with a 403, and the tables that are read live have a policy that says the same. The browser treats half a session as signed out, and asks for the code. A recovery code gets around a lost phone: resetting the password with it takes the authenticator off too.

After signing in, `resume` looks for what was left out when the account was set up: a photo, favourite books, a goal for the year, a recovery code. If any is missing, the welcome opens again with only those steps.

## Without a connection

`src/lib/offline` is what is between the app and the database. Every call that reads something on its `READS` list goes through `net.between`: it asks the database, keeps the answer in IndexedDB, and gives the kept one when there is no connection. Answers are kept by reader and thrown away when they sign out. What is not kept fails with an error that says `offline`, and `LoadError.svelte` says so and loads the page as soon as there is a connection.

`actions.ts` lists what can be done offline: the shelf, the diary, reading progress and goals, likes, saved essays and follows. Each is kept in a queue, changes the kept answers so that the app shows it at once, and is sent in the order it was done when the connection is back. Doing the opposite takes the first one out of the queue. What the database refuses then is dropped, and the reader is told. Essays being written were kept on the device before this and still are, and a message waits in `unsent.ts` under its conversation. Anything else says that it needs a connection.

`net.check` decides whether there is one, by asking the server and not only the browser, which calls a network without internet a connection. The header shows a pill for as long as there is none, with the number of things that wait; it opens `OfflineSheet.svelte`, which lists them. `stock.ts` puts by the feed, conversations and some saved essays now and then, and the service worker keeps the app itself and the pages somebody may begin on. Somebody whose session ran out in the meantime stays signed in and can read; it is renewed with the first connection.

## Android is the same app

`CAPACITOR=1` builds it without a server. It calls Supabase and Open Library itself, and offers updates from this repository’s releases.

A link to the website opens in the app where it is installed. Android asks the website once, on installing, whether that is right, and the answer is `static/.well-known/assetlinks.json`: the name of the app and the fingerprint of the key it is signed with. Which addresses are meant is in `AndroidManifest.xml`. The API, its documentation and the download stay in the browser. A new kind of page has to be added there. `LinksPlugin` tells Settings when somebody’s phone opens links in the browser after all.

Android sometimes starts the window over, for example when the wallpaper changes. `HomeActivity` saves the page, so the reader comes back to it. Until the page has followed the link that opened the app, the link is kept instead.

The app runs in whatever WebView a phone has, which can be years old. `src/lib/older.ts` fills in the few calls those lack. A new one that is younger than Chrome 111 belongs there too.

## Saving

`EssaySession` writes to the device first and to the server when typing pauses. Every essay has a revision number, and a save that began from an older one is refused, which is how two devices find out about each other.

## A year

`my_year` and `shared_year` put the numbers together in the database, from what is there anyway: diary, essays, likes, comments and messages. Only two things are counted for it. `stores/clock.ts` adds up seconds while somebody reads or writes, stops when they look away, and sends them now and then as so many on a day. It also says when an essay by somebody else was read to its end. Both stop with the switch in the settings (`time_off`).

What there is to say about a year, in which order and in what words, is in `src/lib/year.ts`. The slides (`components/year/Story.svelte`), the pictures (`server/year.ts`) and `/stats` all ask it, so a new slide is a line in each of its tables, a component and a drawing. A slide without enough behind it is left out. The last slide holds more than the others; what stands on it, and the colours all of them come in, is in `src/lib/sum.ts`, for `Poster.svelte` and the picture alike.

The shapes on it are in `src/lib/poster.ts`, on the scale of the picture for sharing, and both draw them from there: bookmarks under the shelf, and stamps. The open book and what lies below it (a card with whom they read like, their longest book, a leaf off the calendar) are in `src/lib/spread.ts`: each is one drawing with its words and pictures named beside it, which `Drawn.svelte` sets in the page and `laid` in `server/year.ts` sets for the picture. In the book every week is a line of text, marked as far as there was something in it. The other slides are made in the same way, out of `src/lib/slides.ts`: labels, seals, a stamp for a writer or a reader, the card with whom they read like, and a calendar on the wall. What is of paper on the slides is a little creased and what is of cloth is woven: two tiles in `src/lib/textures`, drawn by `scripts/textures.ts` and laid over the colour (`texture.ts` in drawings, `--weave` and `--creases` in styles). The picture takes its colours from the reader's own, out of their photo or else their identicon (`faceDye` in `marble.ts`), unless they pick others. Whom a reader reads like is one small card at the foot. There are 35 of them in `year.ts`, each with what in a year speaks for it, a drawing and a face in `src/lib/thinkers`; a new one needs all three, and the test says so when one is missing. The faces are from Wikimedia Commons and in the public domain, except Plato (Marie-Lan Nguyen, CC BY 2.5) and Tagore (Georges Chevalier, CC BY 4.0), who are named in `OWED`. The writers on the stamps are looked up by name when they are needed (`server/portraits.ts`, `/api/portraits`): Wikipedia says which picture is theirs and Commons what may be done with it. Only public domain and Creative Commons pictures are taken, and whoever has to be named is named at the foot. Somebody without one has the cover of their book on the stamp.

The backs of books are made from their covers. `src/lib/spine.ts` reads the colours off a cover and decides how the back is bound, `src/lib/shelf.ts` says where each book stands, and `Spine.svelte`, `Shelf.svelte` and `server/og.ts` draw them. `drawBack` lays a back out as shapes and lines of type for a given thickness and length, and all of them draw that. The title picks one of thirteen looks and a typeface, so a book always has the same back. When the title does not fit in full it is set in narrow letters over the whole length instead. The widths of the letters are in `letters.json`; run `scripts/measure-letters.ts` after changing a typeface, and convert it for `server/fonts` too.

A book is as thick as it has pages, in the proportions of a real paperback (`girth` in `spine.ts`): 200 pages are about 7% of its height. Few readers enter that, so `stores/pages.svelte.ts` asks the catalogue for a whole shelf at once (`/api/books/pages`) and keeps the answers in the browser. A shelf waits a moment for them, and corrects itself when they come later. `withPages` in `year.ts` puts them into a year as well, so that the pages, the hours and the longest book are right for somebody who never entered any. A reader sees every slide of their own year; `NOTHING` has the words for the empty ones, and other people only get those with something on them. The marble behind a slide stays from one to the next and is stirred in between, and a book that is on both flies over (`components/year/carry.ts`).

`season()` in `year.ts` brings the year up from the first to the seventh of January by the reader's own calendar. The first device to be opened then calls `year_is_here`, which leaves one notification of the kind `year`. A job in the database (`tell_everyone_of_the_year`, on the first at nine in the morning, UTC) does the same for everybody who has not been here yet.

A shared year is worked out again each time it is opened, in the time zone it was shared from. Messages and whom somebody talks to are never in it. `years_around` lists the followed readers who have shared one, for the feed.

## Notifications while it is closed

They are Web Push throughout, also in the Android app, so there is no Firebase project and no key of Google's.

1. A device leaves its address with `save_push` (`stores/push.svelte.ts`). It is tied to the session, and nothing is sent once that has ended.
2. Triggers on `notifications`, `chat_messages` and `message_likes` say what happened and to which devices, and `pg_net` posts that to `/api/push` after the transaction.
3. `server/push.ts` puts it into words (`tell`), encrypts it for each device, signs it and hands it over. Addresses that are gone are dropped.
4. `service-worker.ts` shows it in a browser, and `PushReceiver.java` on Android. If somebody has the app in front of them just then, only the page is told. Minimised, it counts as closed.

On Android, [UnifiedPush](https://unifiedpush.org) asks Google Play services for an address as a browser does. A phone without them has no notifications. The channels in `PushReceiver.makeChannels` have to match `News['channel']` in `push.ts`.

To send something new, insert into `notifications` and add its words to `tell`. To try it, run the mock database with `PUSH_TO=http://localhost:4173/api/push` and a `PUSH_SECRET`, and `vite preview` with the same secret and a `VAPID_PRIVATE_KEY`.

## The API

All of it comes from one table, `src/lib/api/v1.ts`: the routes, the checks on what is sent, `openapi.json`, the pages under `/developers` and the same in one file at `/developers.md`. To add a call:

1. Describe it there. If it gives something new, describe its fields in `things.ts`.
2. Allow its function in `api_call`, in a new migration.
3. Write its handler in `src/lib/server/api/handlers.ts`.
4. Run `WRITE=1 npx vitest run tests/api-answers.test.ts`.

The last step makes every call against the test database and records what came back in `answers.json`, which is what the documentation shows. Without `WRITE` the same test fails when an answer has a field nobody described, or lacks one that is.

What surrounds the calls is in `guides.ts`: keys, how everything behaves, and things to make. The documentation is only on the website. The Android build leaves its pages out, and the app links to them.

Keys are stored as hashes. None can change a password, a username or other keys, or delete the account.

## What moves

`src/lib/motion.ts` has the movements, and `journey.ts` uses them between pages. A page comes in from where it lies: sideways between the places in the bar, up for something that was opened. Under a row of tabs `turned` does the same. What replaces a `Skeleton` comes in by itself.

Only transforms, opacity and clip paths are animated, and only what can be seen. Whoever asked their device for less movement gets none.

## Light and paper

`paint.ts` draws the light behind every page and `sheets.ts` the paper everyone’s face is cut from, with a small shader each and one clock. `sky.ts` keeps one light for the page. A sheet that opens over it starts from the same colours at the same moment, and new colours spread from where the light comes in. A face and a banner are the same square of paper at the same moment, so someone looks alike wherever they appear. `server/sheet.ts` does the same sums without a graphics card, for the share images.

A reader can choose one light for all of the app. It is a ramp of two to five colours (`ramps.ts`), ready made or one of up to 24 of their own, and `stores/tint.svelte.ts` puts it in place of what a page would have by itself. Its colours are shown as they were chosen, but never brighter on black or darker on paper than the words over them allow: `asChosen` in `light.ts` sees to that, whatever is picked.

A page can have thirty faces on it, so the papers are not drawn on every frame. All that are in sight are drawn together five times a second, and each picture dissolves into the next in the time until the one after it. The dissolve is an animation of opacity that the browser runs by itself, so it moves with every frame of the screen, also while the page is busy.

When somebody shuffles their pattern, or changes their picture, the paper turns into the new one instead of being replaced: a second shader holds both and stirs one into the other from the middle, or on a banner from where the face is. That is drawn for every frame, but only for about a second and only for the papers that change. `Marble` does it by itself whenever its `seed` or `dye` is another one.

Whoever has a picture of their own gets paper in its colours. `dye.ts` sorts what is in the picture by how much it draws the eye: colour before grey, the middle before the edge. The first of them is the field of the paper, and the others take the part their lightness fits. This is done once, on upload, and the five colours are kept at the end of the picture’s address (`…jpg?c=<30 hex digits>`), so every page has them from the start. For a picture older than that, `/api/avatar?of=avatars/…` works them out, and the answer is kept for good. The light behind a profile and its share image use the same five.

## App icons

A reader puts their icon together out of an eye, its colour, what it lies on and an ornament, one for each theme. `src/lib/icons.ts` has the parts and their shapes. `AppIcon.svelte` lays them over one another on a page, and `node scripts/icons.ts` paints the grounds and writes the shapes as Android’s vectors, along with the icons of the website.

Each built-in Android icon has its own launcher entry, an `activity-alias`. Only one is enabled at a time. `android/app/icons.gradle` makes those entries and their icons when the app is built, out of the pairs in `android/app/icons.json`, which the script writes. There are 1,488, and Android takes fewer than 1,500 at once when it is asked for all of them, so `tests/icons.test.ts` counts them: a holiday costs four, and another ground about twenty. That adds a megabyte to the app. Another choice of anything multiplies them, so count before adding one: `tests/icons.test.ts` does.

Custom colours and square photos stay on the device. The browser worker reads the current design from its own cache, draws it with `notification-icon.ts` and selects the matching monochrome eye badge. Android uses the enabled launcher artwork for ordinary notifications and keeps the rendered custom image alongside the schedule. A pinned shortcut can carry the exact custom image. It stays as pinned until the reader updates it, while the app drawer continues to use a packaged entry.

Entries keep their names for good. Whoever has one on that is gone after an update has no icon left, which is why the twenty of 2.5 are still there, looking like the closest there is now.

The home wordmark follows the same holiday preference and refreshes at local midnight and when the page becomes visible. On holidays the ornament gives way to a hat or a lantern, and at night the ground to one in the holiday’s own colours. `EVENTS` says when, the first of two that meet has the day, and the tables for those that go by the moon end in 2032. The page gives the phone a plan for a year ahead, `planOf`, and `Icons.java` wakes up on the days in it, so the hat comes off also when nobody opens the app.

The eye on the start-up screen is a drawing of its own, `splash_eye.xml`, since `Boot.svelte` goes on from it at the same size.

## Covers

Book covers come from Open Library, through `/api/cover/<number>-M.jpg`. Open Library answers after two redirects and a few seconds, and lets nobody keep a picture for more than three hours. Our copy stays at the edge for good, since a number always means the same picture. When it cannot be had, `Cover.svelte` asks Open Library itself.

`covers.ts` remembers what this browser has shown. A cover seen before is there at once, and in another size it stands in until the right one has come. A book’s page keeps the cover that was pressed. Opened by its address, it takes the one most readers here have.

The books a new reader can choose from in the welcome are in `src/lib/famous.json`, in another order each time. `scripts/famous-books.ts` has the list and looks up their ids and covers, so change it there and run it again.

Every book is drawn by `tome.css`, on a page through `Cover.svelte` and inside an essay by `bookHtml` in `markdown/embeds.ts`. How it is made comes from `binding.ts`, which throws dice with the title as the seed: hard or soft, square or round, how thick, the colour of its pages, and one or two small things such as a ribbon, a cloth spine, corners or a varnished pattern. The same title always gives the same book. Colours stick out only at the edges, so that the picture on the front stays as it is. `front()` in `server/og.ts` draws the same for the share images, and has to be changed along with it.

## Share images

Every card is built the same way, by `card()` in `src/lib/server/og.ts`: our name and a word for what it is, the title and what follows from it, a line of facts at the foot, and beside them a sheet of paper with the thing itself on it. A route only says what goes where. The words are set as large as there is room for, and smaller when they would run into each other. satori lays it out, and `scene.ts` and `sheet.ts` draw the light behind it and the paper. With `?shape=square` the sheet is above the words. They come out as JPEG in under a second and are then cached. The share panel fetches its picture before it is opened, once its button has been in sight for a moment (`cards.ts`). Pictures are fetched only from our own storage and from Open Library, never from an address somebody typed.
