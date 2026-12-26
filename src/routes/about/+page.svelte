<script lang="ts">
	import Credits from '$lib/components/Credits.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Paper from '$lib/components/Paper.svelte';
	import { apiDocs } from '$lib/site';
</script>

<Meta title="About" image="/api/og?of=about" description="What Tractatus is, and how to use it." />
<Paper title="About Tractatus">
	<p>Tractatus is a quiet place to publish essays and keep a record of the books you read. There are no ads and nothing is ranked for you: the feed is in the order things were written.</p>

	<h2>Writing</h2>
	<p>Drafts save themselves, and only you can see them. When you publish, an essay gets its own address and preview image. After that, edits wait until you press <em>Update</em>. You can take an essay back to your drafts at any time.</p>
	<p>The editor understands markdown as you type, along with footnotes, formulas and highlighted code. Paste the address of a song, a video or a post on a line of its own and it plays right there. Type <em>/</em> for everything else: callouts, folded sections, tables, cards for books and links. An essay can have a cover, which is what readers see of it in their feed.</p>

	<h2>Books</h2>
	<p>The <a href="/shelf">shelf</a> is for what you want to read; only you can see it. The <a href="/diary">diary</a> is for what you have read, with a rating and a review if you like, and it shows on your profile. Books come from <a href="https://openlibrary.org" target="_blank" rel="noopener">Open Library</a>. If one is missing or wrong, you can fix it there for everyone.</p>

	<h2>Other readers</h2>
	<p>Follow someone and what they publish gathers under <em>Following</em>. You can like and comment on essays and reviews. If somebody is unpleasant, the “…” menu beside anything they wrote lets you report it or block them.</p>

	<h2>If you forget your password</h2>
	<p>We do not ask for an email address, so we cannot send you a reset link. Get a recovery code in <a href="/settings">Settings</a> and keep it somewhere safe. It is the only way back in.</p>

	<h2>On your phone</h2>
	<p>There is <a href="/app">an app for Android</a>. It opens at once, keeps itself up to date and has everything the website has.</p>

	<h2>Reading elsewhere</h2>
	<p>Every author has an RSS feed. Paste a profile’s address into your feed reader, or add <code>/feed.xml</code> to the end of it. The <a href="/feed.xml" data-sveltekit-reload>feed of everything</a> works too.</p>

	<h2>Your own tools</h2>
	<p>Everything in your account can be read and changed from a script, a spreadsheet or another app. <a {...apiDocs()}>The API page</a> shows how.</p>

	<h2>Leaving</h2>
	<p>Settings lets you download everything you have made here as ordinary files, and delete your account. Deleting is immediate and complete.</p>

	{#snippet after()}<Credits />{/snippet}
</Paper>
