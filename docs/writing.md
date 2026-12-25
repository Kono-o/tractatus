# Writing

Essays are stored as plain markdown, so they mean something elsewhere too. You never have to type any of it: everything here is in the toolbar and behind `/`. If you would rather see the markdown itself, the “…” menu switches to it.

## The usual

Headings, **bold**, *italic*, lists, checklists, links, quotations, tables, pictures, and highlighted code all work as they do everywhere.

## The rest

| Write | And get |
| --- | --- |
| `==words==` | A highlight |
| `\|\|words\|\|` | A spoiler, uncovered when pressed |
| `$x^2$`, or `$$` on lines of their own | A formula |
| `[^1]`, and `[^1]: The note.` further down | A footnote |
| `> [!note] Title` | A callout. Also `tip`, `important`, `warning` and `caution` |
| `> [!note]- Title` | The same, folded shut. With `+` it can be folded and starts open |
| `> [!toggle]- Title` | Only the fold, without a box |
| `![](a.jpg){.wide}` | A wide picture. `{.small}` makes a small one |
| Two to four pictures on neighbouring lines | A row of them, side by side |
| `::: card` … `:::` | A link with its picture |

## Things that play

Put an address alone on a line and it becomes a player: Spotify, Apple Music and Podcasts, SoundCloud, Deezer, TIDAL, YouTube, Vimeo, Loom, TikTok, X, Instagram, the Internet Archive, CodePen, Figma, and links straight to sound and video files.

To teach it another, add an entry to `src/lib/markdown/embeds.ts`, and its host to the policy in `svelte.config.js`.

## Finding things as you type

| Key | Finds |
| --- | --- |
| `/` | Anything that can be inserted |
| `[[` | A book or an essay |
| `@` | A reader |

## Covers and earlier versions

A cover is cropped and compressed on your device before it is sent, and the same picture is only ever stored once. Up to fifty earlier versions of an essay are kept, and you can go back to any of them.
