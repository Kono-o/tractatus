<p><a href="https://tractatus-opal.vercel.app">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/readme/banner-dark.svg">
    <img src=".github/readme/banner-light.svg" width="100%" alt="Tractatus. Publish essays. Keep a diary of the books you read.">
  </picture>
</a></p>

Wittgenstein numbered every sentence of his *Tractatus*, so that each could lean on the one before. This page does the same, with less at stake.

**[Open Tractatus](https://tractatus-opal.vercel.app)**, **[get the Android app](https://github.com/Kono-o/tractatus/releases/latest)**, or **[run your own](#6-it-runs-on-your-machine)**.

<br>

## 1. A book is not over when you close it.

**1.1** &ensp; You argue with it on the walk home. You lend it to someone and forget who. A year later one sentence of it comes back, and you cannot say why.

**1.2** &ensp; Tractatus is a place for all of that: essays for what you think, a diary for what you read, and other readers to disagree with.

**1.3** &ensp; Nothing in it is ranked for you. The feed is in the order things were written.

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/readme/feed-dark.webp">
    <img src=".github/readme/feed-light.webp" width="100%" alt="The feed on a desktop, led by an essay called What the ladder is for with a painting by Monet as its cover, and the same essay open on a phone.">
  </picture>
</p>

<br>

## 2. The page should get out of the way.

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/readme/write-dark.webp">
    <img src=".github/readme/write-light.webp" width="100%" alt="An essay being typed. A phrase between equals signs turns into a highlight, a line after an angle bracket into a quotation, and a slash opens a menu that inserts a callout.">
  </picture>
</p>

**2.1** &ensp; Type, and markdown becomes what it means. `/` inserts anything, `[[` finds a book or an essay, `@` finds a reader, and a paragraph can be picked up by its grip and put somewhere better.

**2.11** &ensp; The address of a song, a film or a post, alone on a line, plays where it stands.

**2.12** &ensp; Footnotes, formulas, tables, highlighted code, callouts, folds, and spoilers for the considerate. [All of it is written down here](docs/writing.md).

**2.2** &ensp; Drafts save themselves, on the device as well as the server. What you have published changes only when you say so.

**2.21** &ensp; If two devices edit the same essay, you are asked which to keep. Nothing is quietly overwritten.

**2.3** &ensp; Underneath it is plain markdown, and will still make sense when we are all gone.

<br>

## 3. A book is an object.

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/readme/book-dark.webp">
    <img src=".github/readme/book-light.webp" width="100%" alt="The page of the Tractatus Logico-Philosophicus by Ludwig Wittgenstein. The cover tilts as the pointer passes over it, then opens, and its pages turn to show the description and what readers wrote.">
  </picture>
</p>

**3.1** &ensp; So it has a spine, it catches the light, and you can open it. Inside is what other readers made of it.

**3.2** &ensp; Find one by title, author, ISBN or the barcode on the back. The catalogue is [Open Library](https://openlibrary.org), which anyone can correct.

**3.3** &ensp; Keep a shelf of what to read next, your page in what you are reading now, a goal for the year, and a diary of what you finished, with half stars for the books that nearly made it.

**3.4** &ensp; If you kept all this somewhere else, bring it. Libraries from Goodreads and StoryGraph come in whole.

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/readme/phones-dark.webp">
    <img src=".github/readme/phones-light.webp" width="100%" alt="Three phones: a reader's profile with their favourite books, a year of reading in figures, and the page of a book.">
  </picture>
</p>

**3.5** &ensp; Nobody has to upload a face. Every reader gets a sheet of their own, petals or silk seen too close to be in focus, drawn from nothing but their id.

<br>

## 4. A link should look like where it goes.

<p><img src=".github/readme/cards.webp" width="100%" alt="Four link previews, each with words on black at the left and a rounded panel at the right: a profile with four favourite books on its own marbled paper, an essay beside its painting, a five-star review beside the book, and an essay beside its own first page."></p>

**4.1** &ensp; Send someone an essay and they see its picture, or its first page. Send a book and it lies there on paper in the colours of its own cover, with what readers made of it.

**4.2** &ensp; Each is drawn when somebody first asks for it, and says who, when and how many. There is a square one too, for sending as a picture.

**4.3** &ensp; Every writer also has an RSS feed, because some of us never left.

<br>

## 5. What you make here is yours.

**5.1** &ensp; Download everything as ordinary files, whenever you like. Delete your account and what you wrote goes with it, straight away.

**5.2** &ensp; Anything you can do with your library, a script can do too. Make a key on [its own page](https://tractatus-opal.vercel.app/keys), and:

```bash
curl https://tractatus-opal.vercel.app/api/v1/me/diary \
  -H "Authorization: Bearer trt_…" \
  -d '{ "book": "Beyond Good and Evil", "rating": 4.5 }'
```

**5.21** &ensp; [The documentation](https://tractatus-opal.vercel.app/developers) shows every call with what it takes and what comes back, and you can try it there. [Things to make](https://tractatus-opal.vercel.app/developers/examples) has scripts to copy: your diary in a spreadsheet, what you are reading on your own site, essays published with a push.

**5.22** &ensp; Lists also come as `.csv` and essays as `.md`. For tools there is [`openapi.json`](https://tractatus-opal.vercel.app/api/v1/openapi.json), and for an AI assistant [all of the documentation in one file](https://tractatus-opal.vercel.app/developers.md).

<br>

## 6. It runs on your machine.

**6.1** &ensp; You need Node 22 or later. This starts the whole thing against a throwaway database in memory, with three readers already in it:

```bash
git clone https://github.com/Kono-o/tractatus.git
cd tractatus
npm install
npm run dev:mock
```

Open [localhost:5173](http://localhost:5173) and sign in as `ada`, password `password`.

**6.2** &ensp; It is SvelteKit and Svelte 5 over Supabase, with Tiptap for the editor and Capacitor for Android. Two decisions explain most of the rest:

**6.21** &ensp; *The database keeps the rules.* Who may read, write or delete what is decided in Postgres, so the website, the Android app and the API cannot disagree about it.

**6.22** &ensp; *Pages are made without knowing who asked.* Every public one is the same for everyone, so it can be served from a cache. What is yours is fetched afterwards, by your own browser.

**6.3** &ensp; The rest is in its own place:

| Read | To learn |
| --- | --- |
| [Writing](docs/writing.md) | What an essay can hold, and how to write it |
| [How it is built](docs/architecture.md) | Where things live, and why |
| [Deploying](docs/deploying.md) | How to run it for other people: Supabase, Vercel, Android, moderation |
| [Contributing](CONTRIBUTING.md) | How to set up and test, and what a good change looks like |

<br>

## 7. What it does not have, it passes over in silence.

No ads. No trackers. No cookies. No email address. No streaks.

<br>

---

<a href="https://github.com/Kono-o"><img src="static/maker.webp" width="52" height="52" align="left" alt=""></a>

Made by **[Arya](https://github.com/Kono-o)**.<br>
Something wrong, or missing? [Say so](https://github.com/Kono-o/tractatus/issues).
