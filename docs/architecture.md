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

## Pages are made without knowing who asked

The session is kept in the browser, and sent only with the few requests that need it, such as a picture upload. Public pages come out the same for everyone and are kept at the edge for 30 seconds; anything personal is fetched after the page has loaded.

## Android is the same app

`CAPACITOR=1` builds it without a server. It calls Supabase and Open Library itself, and offers updates from this repository’s releases.

## Saving

`EssaySession` writes to the device first and to the server when typing pauses. Every essay has a revision number, and a save that began from an older one is refused, which is how two devices find out about each other.

## The API

All of it comes from one table, `src/lib/api/v1.ts`. To add an endpoint:

1. Describe it there. Its documentation and its place in `openapi.json` follow from that.
2. Allow its function in `api_call`, in a new migration.
3. Write its handler in `src/lib/server/api/handlers.ts`.

Keys are stored as hashes. None can change a password, a username or other keys, or delete the account.

## Share images

`src/lib/server/og.ts` sets the words with satori, and `scene.ts` draws what they stand beside: the light, the books, the paper and the shadows, pixel by pixel. They come out as JPEG in about a second and are then cached. Pictures are fetched only from our own storage and from Open Library, never from an address somebody typed.
