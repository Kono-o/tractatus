# Contributing

Bugs, corrections and small improvements are welcome as they are. For anything larger, [open an issue](https://github.com/Kono-o/tractatus/issues) first, so that nobody writes something twice.

## Setting up

Node 22 or later.

```bash
npm install
npm run dev:mock
```

That runs the app against the real migrations in an in-memory Postgres. Sign in as `ada`, `bertrand` or `gottlob`, all with the password `password`. Nothing you do there can reach a real database, and it forgets everything when it stops.

## Before you send it

```bash
npm run check         # types
npm test              # the database, markdown and saving
npm run test:e2e      # the built app in Chrome, on a desktop and a phone
```

All three run on every pull request.

## What fits

- **Less.** The best change often takes something away. One button for one thing.
- **Both sizes.** Desktop and phone have their own layouts. On a phone, what is used most is where a thumb is.
- **Both themes.** Black is `#000`, and paper is paper.
- **Flat and solid.** What can be pressed or filled in is `--btn`, and `--chosen` when it is the one picked. No shine, outlines or see-through fills. Only what floats over the page casts a `--shadow`.
- **Quiet motion.** It shows what changed and then stops. It respects reduced motion.
- **Plain words.** Say what a thing does. An error says what happened and what to do next.
- **Rules in the database.** If it is about who may do what, it belongs in a migration, with a test.

Migrations are never edited once they are on `master`. Add another.

## Commands

| Run | For |
| --- | --- |
| `npm run dev` | The app against the project in `.env` |
| `npm run dev:mock` | The app against the throwaway one |
| `npm run dev:phone` | Prints the address to open on a phone |
| `npm run build` | The website |
| `npm run cap:sync` | The Android app’s files, copied into `android/` |
| `npm run build:apk:release` | A signed APK. See [Deploying](docs/deploying.md#android) |

## The eye

It is drawn once, in `src/lib/eye.ts`. The logo and the link cards read it from there. The icons are files, so after changing it:

```bash
node scripts/icons.ts          # the browser tab, the home screen and Android
node scripts/readme/banner.ts  # the top of the README
```

and raise `DESIGN` in `src/lib/components/Meta.svelte`, or old link cards stay for a month.

## The pictures in the README

They are the real app, driven by a script, with invented readers in it. After changing how something looks:

```bash
node scripts/readme/banner.ts
MOCK_WORLD=scripts/readme/world.ts npm run dev:mock     # leave it running
node scripts/readme/record.ts                           # in another terminal; needs ffmpeg
```
