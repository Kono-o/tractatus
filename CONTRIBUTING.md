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
```

and raise `DESIGN` in `src/lib/components/Meta.svelte`, or old link cards stay for a month.

## The pictures in the README

The screenshots and animations use the local app with fictional accounts and reading histories from [world.ts](scripts/readme/world.ts). Install Google Chrome, FFmpeg with animated WebP support and ImageMagick (the `convert` command). Run these commands from the repository root in separate terminals.

```bash
# Start a fresh mock server with the README data
MOCK_WORLD=scripts/readme/world.ts npm run dev:mock
```

```bash
# Once the site is ready, capture all scenes in dark mode
node scripts/readme/record.ts
```

Pass `banner`, `book`, `phones`, `feed`, `chat`, `write`, `pattern`, `icons` or `intro` to refresh a single scene. Use `gallery` for the bindings and gradients, and `social` for `.github/social.png`, the picture GitHub shows with a link. That one is uploaded by hand under Settings → General → Social preview. Each animation also generates a still image for readers who prefer reduced motion. The feed uses J. M. W. Turner’s [Norham Castle, Sunrise](https://commons.wikimedia.org/wiki/File:Jmw_turner,_norham_castle,_alba,_1845_ca.jpg). Allow network access for the painting and Open Library covers. Check the results in `.github/readme/` before committing. Stop the demo before running browser tests so they start with the usual accounts.
