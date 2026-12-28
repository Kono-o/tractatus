<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { SvelteSet } from 'svelte/reactivity';
	import { auth } from '$lib/api/auth.svelte';
	import { apiDocs } from '$lib/site';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import Credits from '$lib/components/Credits.svelte';
	import Eye from '$lib/components/Eye.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Says from '$lib/components/Says.svelte';
	import Scene from '$lib/components/Scene.svelte';

	/**
	 * What this is, written the way the book it is named after was: seven sentences, and under each what
	 * follows from it. The eye that is open at the top shuts at the seventh.
	 */
	const seen = new SvelteSet<string>();
	/** Each picture comes together once enough of it is there to be watched. */
	const watch = (what: string): Attachment => (node) => {
		const eye = new IntersectionObserver(([{ isIntersecting }]) => isIntersecting && (seen.add(what), eye.disconnect()), { threshold: 0.45 });
		eye.observe(node);
		return () => eye.disconnect();
	};
</script>

{#snippet head(n: number, title: string)}
	<h2 id={String(n)}><a href="#{n}" aria-label="Link to {n}">{n}</a><span>{title}</span></h2>
{/snippet}

<Meta title="About" image="/api/og?of=about" description="What Tractatus is, and how to use it." />

<article class="shell">
	<header>
		<div class="eye" aria-hidden="true"><Eye open={1} from={0} lively greet="glad" size={240} stroke={1.1} /></div>
		<div>
			<h1>A quiet place for books, and for what you make of them</h1>
			<p>Ludwig Wittgenstein numbered every thought in the <i>Tractatus</i>, the one book of philosophy he published in his life. We borrowed the name, so this page does the same.</p>
		</div>
	</header>

	<section class="wide">
		{@render head(1, 'Tractatus is for writing essays, and for remembering what you read.')}
		<div class="lines">
			<Says n="1.1">There are no ads, and it costs nothing.</Says>
			<Says n="1.2">Nothing is ranked for you. The feed is in the order things were written.</Says>
			<Says n="1.3">What it is made of is <a href="https://github.com/Kono-o/tractatus" target="_blank" rel="noopener">open to read</a>, down to the last line.</Says>
		</div>
	</section>

	<section>
		<div class="picture" {@attach watch('books')}><Scene of="books" on={seen.has('books')} /></div>
		<div class="words">
			{@render head(2, 'What you read adds up.')}
			<Says n="2.1">The <a href="/diary">diary</a> is for what you have read, with a rating and a review if you like. It shows on your profile.</Says>
			<Says n="2.2">The <a href="/shelf">shelf</a> is for what you want to read. Only you can see it.</Says>
			<Says n="2.3">Books come from <a href="https://openlibrary.org" target="_blank" rel="noopener">Open Library</a>. If one is missing or wrong, you can fix it there for everyone.</Says>
		</div>
	</section>

	<section>
		<div class="picture" {@attach watch('essay')}><Scene of="essay" on={seen.has('essay')} /></div>
		<div class="words">
			{@render head(3, 'What you make of it deserves a page.')}
			<Says n="3.1">Drafts save themselves, and only you can see them.</Says>
			<Says n="3.2">A published essay has an address, a cover and a preview image of its own. Later edits wait until you press <em>Update</em>, and you can take it back to your drafts at any time.</Says>
			<Says n="3.3">The editor understands markdown as you type, with footnotes, formulas and highlighted code.</Says>
			<Says n="3.31">Paste the address of a song, a video or a post on a line of its own, and it plays right there.</Says>
			<Says n="3.32">Type <kbd>/</kbd> for everything else: callouts, folded sections, tables, cards for books and links.</Says>
			<Says n="3.4">Name a reader with <kbd>@</kbd>, or quote a passage from somebody else’s essay. They are told, and the quotation leads back to where it stands.</Says>
		</div>
	</section>

	<section>
		<div class="picture" {@attach watch('readers')}><Scene of="readers" on={seen.has('readers')} /></div>
		<div class="words">
			{@render head(4, 'You are not the only reader.')}
			<Says n="4.1">Follow someone, and what they publish gathers under <em>Following</em>.</Says>
			<Says n="4.2">Essays and reviews can be liked, and talked about underneath. A comment can bring a book, a passage or a link along.</Says>
			<Says n="4.21">Readers can also <a href="/messages">write to each other</a>, two at a time or in a group. You choose who may write to you.</Says>
			<Says n="4.3">If somebody is unpleasant, the “…” menu beside anything they wrote lets you report it or block them.</Says>
		</div>
	</section>

	<section>
		<div class="picture" {@attach watch('app')}><Scene of="app" on={seen.has('app')} /></div>
		<div class="words">
			{@render head(5, 'It goes where you go.')}
			<Says n="5.1">There is <a href="/app">an app for Android</a>. It opens at once, keeps itself up to date and has everything the website has.</Says>
			<Says n="5.2">Every author has an RSS feed. Paste a profile’s address into your feed reader, or add <code>/feed.xml</code> to the end of it. The <a href="/feed.xml" data-sveltekit-reload>feed of everything</a> works too.</Says>
			<Says n="5.3">Everything in your account can be read and changed from a script, a spreadsheet or another app. <a {...apiDocs()}>The API page</a> shows how.</Says>
		</div>
	</section>

	<section class="wide">
		{@render head(6, 'What is yours stays yours.')}
		<div class="lines">
			<Says n="6.1">We do not ask for an email address, so we cannot send you a link when you forget your password. A recovery code from <a href="/settings">Settings</a> is the only way back in.</Says>
			<Says n="6.2">Everything you have made here can be downloaded there, as ordinary files that open anywhere.</Says>
			<Says n="6.3">Your account can be deleted there too. That is immediate, and nothing is left of it.</Says>
		</div>
	</section>

	<section class="last" {@attach watch('end')}>
		<div class="eye" aria-hidden="true"><Eye open={seen.has('end') ? 0 : 1} size={132} stroke={1.3} /></div>
		{@render head(7, 'What you keep to yourself, nobody sees.')}
		{#if auth.ready && !auth.signedIn}<button type="button" class="btn btn--primary" onclick={() => (dialogs.signIn = { reason: '', join: true })}>Create an account</button>{/if}
	</section>

	<div class="credits"><Credits /></div>
</article>

<style>
	article {
		--margin: 2.75rem;
		max-width: calc(68rem + 2 * var(--pad));
		padding-block: clamp(1rem, 5vh, 3.5rem) 2rem;
	}
	header {
		display: grid;
		gap: 0.5rem;
	}
	header .eye {
		margin: -0.75rem 0 -0.75rem -0.5rem;
	}
	.eye :global(svg) {
		display: block;
	}
	header .eye :global(svg) {
		width: 7.5rem;
		height: 7.5rem;
	}
	h1 {
		max-width: 15em;
		font-size: clamp(2.375rem, 1.5rem + 3.6vw, 4.25rem);
		font-weight: 370;
		line-height: 1.02;
		letter-spacing: -0.034em;
		text-wrap: balance;
	}
	header p {
		max-width: 34rem;
		margin-top: 1.25rem;
		font: 400 1.1875rem/1.5 var(--text);
		color: var(--muted);
		text-wrap: pretty;
	}
	section {
		display: grid;
		gap: 1.25rem;
		margin-top: 4rem;
	}
	.words,
	.lines {
		display: grid;
		align-content: center;
		gap: 0.875rem;
	}
	h2 {
		display: grid;
		grid-template-columns: var(--margin) minmax(0, 1fr);
		align-items: baseline;
		scroll-margin-top: calc(var(--header-h) + 2rem);
		font-size: clamp(1.75rem, 1.25rem + 2vw, 2.75rem);
		font-weight: 370;
		line-height: 1.08;
		letter-spacing: -0.028em;
		text-wrap: balance;
	}
	h2 a {
		color: var(--hint);
		transition: color 0.2s;
	}
	h2 a:hover,
	h2:target a {
		color: var(--accent);
	}
	.words h2 {
		margin-bottom: 0.375rem;
	}
	.picture {
		display: grid;
		place-content: center;
		min-height: 19rem;
	}
	.last {
		justify-items: center;
		gap: 0;
		margin-top: 6rem;
		text-align: center;
	}
	.last h2 {
		display: block;
		max-width: 11em;
	}
	.last h2 a {
		margin-right: 0.35em;
	}
	.last .btn {
		margin-top: 1.75rem;
		min-height: 3rem;
		padding-inline: 1.5rem;
	}
	.credits {
		max-width: 40rem;
		margin: 6rem auto 0;
	}
	@media (min-width: 900px) {
		article {
			--margin: 4rem;
		}
		header {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
			gap: 3rem;
			min-height: 19rem;
		}
		header .eye {
			order: 1;
			margin: 0;
		}
		header .eye :global(svg) {
			width: 15rem;
			height: 15rem;
		}
		section {
			margin-top: 5rem;
		}
		section:not(.wide, .last) {
			grid-template-columns: minmax(0, 1fr) minmax(0, 26rem);
			gap: 4rem;
			align-items: center;
		}
		.picture {
			order: 1;
			min-height: 23rem;
		}
		.wide h2 {
			max-width: 22em;
		}
		/* Three of equal weight, under the sentence they belong to. */
		.lines {
			--margin: 2.75rem;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 2.5rem;
			margin-top: 0.75rem;
			padding-left: 4rem;
		}
	}
</style>
