<h1 align="center">
  <a href="https://tractatus-opal.vercel.app">
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/banner-still.webp">
  <img src=".github/readme/banner.svg" width="100%" alt="Tractatus">
</picture>
  </a>
</h1>

<p align="center">
  Keep a reading diary, write essays and follow readers whose shelves you’d like to browse.
</p>

<p align="center">
  <strong><a href="https://tractatus-opal.vercel.app">Web app</a></strong> ·
  <strong><a href="https://tractatus-opal.vercel.app/app">Android APK</a></strong> ·
  <a href="https://github.com/Kono-o/tractatus/releases/latest">Release notes</a>
</p>

<p align="center">
  <a href="#library">Library</a> ·
  <a href="#reading">Reading</a> ·
  <a href="#writing">Writing</a> ·
  <a href="#messages">Messages</a> ·
  <a href="#your-year">Your year</a> ·
  <a href="#profiles">Profiles</a><br>
  <a href="#android">Android</a> ·
  <a href="#account-and-data">Data &amp; API</a> ·
  <a href="#run-locally">Setup</a>
</p>

## Library

Start with the book on your desk. In [Books](https://tractatus-opal.vercel.app/books), search by title, author or ISBN, or scan the barcode with your phone. Open the cover to turn through the description and readers’ reviews. Book details come from [Open Library](https://openlibrary.org).

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/book-still.webp">
  <img src=".github/readme/book.webp" width="100%" alt="Opening Wittgenstein’s Tractatus Logico-Philosophicus, turning to the description and reading a review.">
</picture>

### From the shelf to the diary

| What you want to do | Where to go |
| --- | --- |
| Remember a recommendation | Add the book to your **Shelf**. Other readers can see the count. Only you can see the titles. |
| Keep your place | Choose **Create → Start reading**. Use **Update page** in the diary as you go. |
| Record a finish | Choose **I finished it**, or **Log a book** for an earlier read. Add dates, a half-star rating and a review. Diary entries are public. |
| Read it again | Mark the new entry as a reread so you can look back at both readings. |
| Put together a reading order | Make a **List**, rank the books and decide whether to share it. |

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/phones-still.webp">
  <img src=".github/readme/phones.webp" width="100%" alt="The diary, yearly goal and favourite books give way to a ranked reading list, the Following feed and another reader’s profile.">
</picture>

In **Library → Diary → Stats**, set a yearly goal and see which months you read the most. The ratings chart collects your scores across books. If you already keep a log on Goodreads or StoryGraph, [import your CSV](https://tractatus-opal.vercel.app/settings#import) to bring that history with you.

## Reading

The [feed](https://tractatus-opal.vercel.app) opens with the newest essays. **Everyone** is a good place to find a writer. **Following** brings together essays and book reviews from the people you follow.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/feed-still.webp">
  <img src=".github/readme/feed.webp" width="100%" alt="Ines’s essay Looking at the duck twice opens from the desktop feed. On the phone the reader moves down to The second look.">
</picture>

- **Find your way back.** Save an essay for later, browse its tags or open the author’s profile. Recently opened pages are also available offline.
- **Settle in.** Adjust the type size in the reader and jump between headings from the contents menu. Open a footnote without losing your place.
- **Join the discussion.** Comment under an essay or a review. You can name a reader with `@`, attach a book or another essay, or quote the lines you mean.
- **Use your own reader.** To read in your own feed reader, subscribe to [all essays](https://tractatus-opal.vercel.app/feed.xml) or add `/feed.xml` to a writer’s profile URL.

## Writing

Choose **Create → Write an essay**. The editor formats Markdown as you type. Use the toolbar to work visually, or open the **…** menu to edit the source directly.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/write-still.webp">
  <img src=".github/readme/write.gif" width="100%" alt="Drafting A ladder in the margin, highlighting a phrase and using the slash menu to add a note.">
</picture>

| Type | What happens |
| --- | --- |
| `[[` | Find a book, or anybody’s essay, to link in the text. |
| `@` | Mention a reader. They get a notification. |
| `/` | Insert a block, such as a table, a folded note or a reference to another essay. |
| `==a passage==` | Highlight a phrase. |
| `[^1]` | Point to a footnote defined with `[^1]:` further down. |

Paste a YouTube, Vimeo or Spotify address on a line of its own and it plays in the essay. Any other link becomes a card with its title and picture.

The [writing guide](docs/writing.md) covers references, equations, code, spoilers, callouts, image layouts and embedded media.

### Drafts and revisions

Drafts save on your device and in your account. **Library → Essays** keeps drafts and published work together. If the same draft changes on two devices, you can choose which copy to keep. You can also restore up to 50 earlier versions.

Add a cover and tags, then choose **Publish** to review the address. After publication, you can keep revising privately. Readers see the last published version until you choose **Update**. Return the essay to drafts to take it out of public view.

## Messages

[Message](https://tractatus-opal.vercel.app/messages) another reader, or start a group of up to 32.

<p align="center">
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/chat-still.webp">
  <img src=".github/readme/chat.webp" width="100%" alt="The Thursday book club picks its next book in a group chat. On the phone, Wren quotes a line from Ines’s essay.">
</picture>
</p>

- **Send what you are reading.** The paperclip attaches a book, an essay, a review or a list. For an essay or a review you can pick the exact passage. **Share** does the same from any page.
- **Answer one message.** Swipe it on a phone, or use the arrow beside it. Pressing the quoted message takes you back to the original.
- **Decide who gets through.** Readers you don’t follow send a request first. In **Settings → Privacy**, limit messages to people you follow or turn them off.

Messages aren’t end-to-end encrypted.

## Notifications

Messages, comments, mentions, likes, follows and new essays reach you while Tractatus is closed. They are on from the start: your phone or browser asks once whether that is all right, and **Settings → This device** turns them off. A message shows the last few things that were said, and pressing it opens the conversation.

Conversations you mute stay quiet. On Android each kind can be turned off by itself in the phone’s settings, and they need Google Play services. Nothing is shown while you are looking at Tractatus.

## Your year

Open **Library → Stats** to see the books, pages, essays, hours and days of any year, or of all of them.

**Play the year as slides.** On 1 January you get a notification that it’s ready, and it stays at the top of the feed for a week. Watch it or make it smaller and only a small button is left there. You don’t have to wait for that: Stats plays the year so far whenever you like, and the years before it. Tap or use the arrow keys to move on, and hold to pause.

**Share a slide** as a tall picture for stories or a square one for everything else. The last one has the whole year on it. All of them come in the colours of your own picture, in those of your theme, or in six others. **Save all** gives you every slide at once. To let people see all of it, switch on **Anyone with the link can see it** and send them the link. Readers who follow you then find it on their feed too. Messages and whom you talk to are never in it.

Time spent reading essays and writing is counted by the day, and only you see it. The switches at the bottom of **Stats** turn that off and delete what was counted.

## Profiles

Pick four favourite books, add a bio and link to your own site. Share your profile, a book, an essay or a review and the link comes with a preview image.

<p align="center">
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/pattern-still.webp">
  <img src=".github/readme/pattern.webp" width="76%" alt="Shuffling the generated pattern in Settings changes the avatar and profile banner together.">
</picture>
</p>

Upload a picture or choose **New pattern** to change the colours of your avatar and banner together. During setup you can tap an earlier pattern to bring it back.

### Covers, light and icons

<p align="center">
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/bindings-still.webp">
  <img src=".github/readme/bindings.webp" width="32%" alt="A moving fan of clothbound books from the diary.">
</picture>
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/gradients-still.webp">
  <img src=".github/readme/gradients.webp" width="32%" alt="Ten of the background gradients flowing into one another.">
</picture>
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/icons-still.webp">
  <img src=".github/readme/icons.webp" width="32%" alt="Two scrolling columns of app icons, each put together from an eye, a background and an ornament.">
</picture>
</p>

**Covers.** Look closely at a book and you might see a ribbon, dyed page edges or a pressed pattern. The title determines the details, so you can recognise the same copy in a list, a search result or an essay. Books without cover art get a cloth binding.

**Themes.** In **Settings → Appearance**, open **Theme** and choose one of sixteen, or make your own out of two to five colours. You can have up to 24 of them. Book and profile pages can take their colours from the cover or avatar. Under **Motion**, choose Lively, Calm or Still.

**Icons.** On Android, build your own in **Settings → Appearance → App icon**. Pick an open or a shut eye, its colour, an ornament and a background: ten materials, from marble and cloth to leather, metal and wood, in up to nine colours each. Do that once for dark mode and once for light mode. The icon also dresses up for 37 holidays, such as Diwali, Eid, Christmas, Onam, Las Fallas and Lunar New Year, unless you turn that off.

## Android

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/intro-still.webp">
  <img align="right" src=".github/readme/intro.webp" width="28%" alt="The Android welcome tour moves from the opening eye to books, writing and readers.">
</picture>

[Download the latest APK](https://tractatus-opal.vercel.app/app) for Android 7 or later. Install updates over your existing copy to keep your sign-in and preferences.

**On first launch**, swipe through the introduction. When you create an account, you can choose a pattern, pick favourite books and find readers to follow.

**Choose your starting page** in **Settings → Open on**. Start in the diary to update your page, in Books to look up a title or in the feed to catch up on essays.

**Open shared links** directly in the app. If your phone sends them to the browser, look for **Settings → Links to Tractatus → Open them here**.

**Updates** appear in the app when a new version is available. Android may ask for permission to install the update.

<br clear="right">

## Account and data

**Save a recovery code when you sign up.** Tractatus uses a username and password. There’s no email reset. Go to **Settings → Signing in → Get a code** and keep it somewhere safe.

**Turn on two-factor authentication** under **Settings → Signing in** if you want a code from an app such as Authy or Google Authenticator to be needed as well as your password. If you lose your phone, your recovery code still gets you in.

[Settings](https://tractatus-opal.vercel.app/settings) also lists signed-in devices and lets you sign them out. Under **Privacy**, choose who can message you and see whom you’ve blocked. Under **Your data**, download a ZIP with your essays and drafts in Markdown, your diary and shelf in CSV, and a JSON export. See [Privacy](https://tractatus-opal.vercel.app/privacy) for what’s public and what stays on your device.

<details>
<summary><strong>Using the API</strong> · Fetch your current reading list</summary>

To fetch the books you’re currently reading, create a [key with read access](https://tractatus-opal.vercel.app/keys) and set it as `TRACTATUS_KEY` in your environment.

```bash
curl --fail --silent --show-error \
  -H "Authorization: Bearer $TRACTATUS_KEY" \
  'https://tractatus-opal.vercel.app/api/v1/me/diary?status=reading'
```

The [API reference](https://tractatus-opal.vercel.app/developers) includes an interactive console, [example scripts](https://tractatus-opal.vercel.app/developers/examples) and an [OpenAPI specification](https://tractatus-opal.vercel.app/api/v1/openapi.json).

</details>

## Run locally

Use Node.js 24 and npm. The local demo runs the database migrations in memory and starts with three sample accounts. It needs no Supabase credentials.

```bash
git clone https://github.com/Kono-o/tractatus.git
cd tractatus
npm ci
npm run dev:mock
```

Open [localhost:5173](http://localhost:5173) and sign in as `ada`, `bertrand` or `gottlob` with the password `password`. Stopping the mock server clears your changes.

Tractatus uses SvelteKit and Svelte 5, Tiptap for editing, Supabase Postgres for storage and Capacitor for Android.

[Architecture](docs/architecture.md) · [Deployment](docs/deploying.md) · [Contributing and tests](CONTRIBUTING.md) · [Report an issue](https://github.com/Kono-o/tractatus/issues)

---

Created by [Arya](https://github.com/Kono-o). Named after Ludwig Wittgenstein’s *Tractatus Logico-Philosophicus*.
