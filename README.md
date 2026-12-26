<h1 align="center"><a href="https://tractatus-opal.vercel.app"><img src=".github/readme/banner.jpg" width="100%" alt="Tractatus"></a></h1>

<p align="center">
  A reading diary and a place to publish essays, on the web and Android.
</p>

<p align="center">
  <strong><a href="https://tractatus-opal.vercel.app">Web app</a></strong> ·
  <a href="https://tractatus-opal.vercel.app/app">Android</a> ·
  <a href="#run-locally">Setup</a> ·
  <a href="https://tractatus-opal.vercel.app/developers">API</a>
</p>

![The desktop feed beside the same essay open on a phone. In “Looking at the duck twice”, Ines writes about the duck-rabbit in Wittgenstein’s Philosophical Investigations.](.github/readme/feed.webp)

<p align="center">
  <a href="#library">Library</a> ·
  <a href="#writing">Writing</a> ·
  <a href="#reading">Reading</a> ·
  <a href="#account-and-data">Account</a>
</p>

## Appearance

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/bindings-still.webp">
    <img src=".github/readme/bindings.gif" width="32%" alt="Fans of clothbound books by Wittgenstein, Kant, Nietzsche and other philosophers">
  </picture>
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/gradients-still.webp">
    <img src=".github/readme/gradients.gif" width="32%" alt="The ten gradient presets, starting with Aurora">
  </picture>
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/icons-still.webp">
    <img src=".github/readme/icons.gif" width="32%" alt="All twenty Android launcher icons, four at a time">
  </picture>
</p>

**Books.** When a book has no cover image, Tractatus gives it a cloth binding. Select a cover to flip through a description and reviews.

**Gradients.** Open **Settings → Light** to choose one of ten presets or mix your own colours. You can keep the colours of individual covers and profile pictures on book and reader pages.

**Android icons.** In **Settings → App icon**, pick an icon for each theme. Your home screen updates when you leave the app.

## Library

Find a book by title, author or ISBN, or scan its barcode. Book details come from [Open Library](https://openlibrary.org). Each book has a page where you can read other people’s reviews alongside your own.

<details>
<summary>Open Wittgenstein’s <em>Tractatus Logico-Philosophicus</em></summary>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/book-still.webp">
  <img src=".github/readme/book.webp" width="100%" alt="Opening Wittgenstein’s Tractatus Logico-Philosophicus and turning from the cover to the description and a reader’s review.">
</picture>

</details>

To start a diary entry from anywhere in the app, choose **Create → Start reading**. For a book you’ve already finished, choose **Log a book**.

- **Shelf** holds books you want to read. Only you can see the titles. Your profile shows the count.
- **Diary** shows what you’re reading and what you’ve finished. Update your page as you go. You can add dates, mark a reread, rate the book in half stars or write a review. Diary entries are public.
- **Lists** let you group books for a class, a reading group or a project. You can rank the books and choose which lists to share.

Open **Library → Diary → Stats** to set a yearly goal, see how your reading varies by month and look back at your ratings. If you already use Goodreads or StoryGraph, you can [import your CSV](https://tractatus-opal.vercel.app/settings#import) in Settings.

![Three views on a phone. The diary shows Kant in progress, Stats shows ten of twelve books finished, and the public profile displays four favourites.](.github/readme/phones.webp)

## Writing

Choose **Create → Write an essay**. You’ll find your drafts and published work under **Library → Essays**. The editor formats Markdown as you type. You can also use the toolbar or switch to the Markdown source.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/write-still.webp">
  <img src=".github/readme/write.gif" width="100%" alt="Drafting a note on proposition 6.54 of the Tractatus, highlighting a phrase and inserting a callout with the slash menu.">
</picture>

Type `[[` to link a book or essay, `@` to mention a reader, or `/` to insert a block. Wrap a phrase in `==` to highlight it. Paste a supported media URL on its own line to embed a player or post.

Drafts save automatically on your device and in your account. If you edit the same draft on two devices, you can choose which version to keep. You can also restore an earlier version.

Add a cover and tags, then choose **Publish** to review the address and confirm. You can keep editing privately while readers see the published version. Choose **Update** to share your changes, or return the essay to drafts to remove it from public view.

The [writing guide](docs/writing.md) covers footnotes, equations, code, spoilers, image layouts and embeds.

## Reading

The feed shows essays in chronological order. Switch from **Everyone** to **Following** to see just the writers you follow. You can browse by topic, save an essay for later, or join the discussion under an essay or review.

- **Essay reader.** Adjust the text size and use the contents menu to jump between sections in longer essays. You can revisit recently opened pages offline.
- **Profiles and sharing.** Pick favourite books, add a bio and choose a picture or a generated avatar. Links to profiles, essays, books and reviews include a preview image.
- **RSS.** Subscribe to [all essays](https://tractatus-opal.vercel.app/feed.xml) or append `/feed.xml` to a writer’s profile URL.

## Account and data

**Save a recovery code when you sign up.** Tractatus uses a username and password. There’s no email reset. Go to **Settings → Signing in → Get a code** and keep it somewhere safe.

[Settings](https://tractatus-opal.vercel.app/settings) also lists signed-in devices and lets you sign them out. Under **Your data**, download a ZIP with your essays and drafts in Markdown, your diary and shelf in CSV, and a JSON export. See [Privacy](https://tractatus-opal.vercel.app/privacy) for what’s public and what stays on your device.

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
