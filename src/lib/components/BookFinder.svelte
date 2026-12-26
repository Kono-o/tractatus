<script lang="ts">
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Check from '@lucide/svelte/icons/check';
	import Plus from '@lucide/svelte/icons/plus';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { coverUrl, type BookSummary } from '$lib/api/books';
	import { arrows } from '$lib/arrows';
	import { asBook, bookLookup } from '$lib/book-lookup.svelte';
	import { bookHref, searchHref } from '$lib/links';
	import { swap } from '$lib/motion';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { recent } from '$lib/stores/recent.svelte';
	import BookLine from './BookLine.svelte';
	import Note from './Note.svelte';
	import SearchField from './SearchField.svelte';

	/** Finds a book without leaving the page: the first few drop down under the box as it is typed in. */
	let { ideas = [] }: { ideas?: string[] } = $props();

	const lookup = bookLookup(6);
	const text = $derived(lookup.query.trim());
	let node = $state<HTMLFormElement>();
	let open = $state(false);
	const shown = $derived(open && text.length > 1);

	$effect(() => void diary.need(auth.userId));

	function all() {
		if (!text) return;
		recent.add(text);
		open = false;
		void goto(searchHref(text));
	}
	function log(book: BookSummary) {
		if (dialogs.requireSignIn(auth.signedIn, 'Sign in to log this book in your diary.')) dialogs.editLog(asBook(book), diary.of(book.olid));
	}
</script>

<svelte:window onpointerdown={(e) => open && !node?.contains(e.target as Node) && (open = false)} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
	bind:this={node}
	{@attach arrows}
	action="/search"
	role="search"
	aria-label="Find a book"
	onsubmit={(e) => (e.preventDefault(), all())}
	onfocusin={() => (open = true)}
	onfocusout={(e) => e.relatedTarget && !node?.contains(e.relatedTarget as Node) && (open = false)}
	onkeydown={(e) => {
		if (e.key !== 'Escape' || !shown) return;
		// The browser would empty the box. The first press only puts the list away.
		e.preventDefault();
		open = false;
	}}
>
	<SearchField
		bind:value={lookup.query}
		name="q"
		label="Find a book"
		placeholder={ideas.length ? 'Look for' : 'Find a book'}
		{ideas}
		hint="Title, author or ISBN"
		busy={lookup.busy}
		oninput={() => (open = true)}
		onscan={(isbn) => ((lookup.query = isbn), (open = true))}
	/>
	{#if shown}
		<div class="drop" transition:swap={{ duration: 180, y: -8 }}>
			{#if lookup.error}<Note of={lookup.error} />
			{:else if lookup.none}<Note tone="info" of="Nothing found. Try only the title, or only the author." />
			{:else if lookup.near && lookup.items.length}<p>Nothing matches exactly. The nearest:</p>{/if}
			{#if lookup.items.length}
				<ul class={{ stale: lookup.busy }}>
					{#each lookup.items as book (book.olid)}
						{const mine = $derived(diary.of(book.olid))}
						<li>
							<!-- While newer ones are on their way, Enter should not open an old one. -->
							<a href={bookHref(book.olid)} data-item={lookup.busy ? undefined : ''} onclick={() => recent.add(text)}>
								<BookLine title={book.title} note={[book.author, book.year].filter(Boolean).join(', ')} cover={coverUrl(book.coverI, 'S')} />
							</a>
							<button type="button" class={['iconbtn', { mine }]} aria-label="{mine ? 'Edit your log of' : 'Log'} {book.title}" title={mine ? 'In your diary' : 'Log this book'} onclick={() => log(book)}>
								{#if mine}<Check size={18} />{:else}<Plus size={18} />{/if}
							</button>
						</li>
					{/each}
				</ul>
			{:else if lookup.busy}
				<ul aria-hidden="true">{#each [62, 44, 53, 48] as width (width)}<li class="ghost"><i></i><span><b style:width="{width}%"></b><b style:width="{width - 22}%"></b></span></li>{/each}</ul>
			{/if}
			<a class="all" href={searchHref(text)} data-item onclick={(e) => (e.preventDefault(), all())}><span>All results for “{text}”</span><ArrowRight size={16} /></a>
		</div>
	{/if}
</form>

<style>
	form {
		position: relative;
		z-index: 10;
	}
	.drop {
		position: absolute;
		inset: calc(100% + 0.5rem) 0 auto;
		overflow-y: auto;
		overscroll-behavior: contain;
		max-height: min(32rem, 62dvh);
		padding: 0.5rem;
		border: 1px solid var(--rule);
		border-radius: 1.5rem;
		background: var(--card);
		box-shadow: var(--shadow);
	}
	p {
		padding: 0.75rem 0.75rem 0.5rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		padding-right: 0.375rem;
		border-radius: 1rem;
		transition: background-color 0.12s;
	}
	li > a {
		flex: 1;
		min-width: 0;
		padding: 0.5rem 0.625rem;
		outline: none;
	}
	li:is(:hover, :has(a:focus)),
	.drop:not(:has([data-item]:focus)) li:first-child:has([data-item]) {
		background: var(--surf);
	}
	li .iconbtn:hover {
		background: var(--raised);
	}
	.mine {
		color: var(--sage);
	}
	.stale {
		opacity: 0.5;
		transition: opacity 0.2s 0.15s;
	}
	.all {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 2.875rem;
		margin-top: 0.25rem;
		padding-inline: 0.875rem;
		border-radius: 1rem;
		font-size: 0.875rem;
		color: var(--muted);
		outline: none;
		transition: background-color 0.12s, color 0.12s;
	}
	.all span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.all :global(svg) {
		flex: none;
		transition: translate 0.25s var(--ease);
	}
	.all:is(:hover, :focus) {
		background: var(--surf);
		color: var(--ink);
	}
	.all:is(:hover, :focus) :global(svg) {
		translate: 3px 0;
	}
	.ghost {
		gap: 0.875rem;
		padding: 0.5rem 0.625rem;
		animation: wait 1.1s ease-in-out infinite alternate;
	}
	.ghost i {
		flex: none;
		width: 2.25rem;
		aspect-ratio: 2 / 3;
		border-radius: 0.25rem;
		background: var(--raised);
	}
	.ghost span {
		flex: 1;
	}
	.ghost b {
		display: block;
		height: 0.6875rem;
		margin-block: 0.4375rem;
		border-radius: 99px;
		background: var(--raised);
	}
	@media (min-width: 900px) {
		ul {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.125rem 0.5rem;
		}
	}
	@keyframes wait {
		to {
			opacity: 0.45;
		}
	}
</style>
