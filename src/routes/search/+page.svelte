<script lang="ts">
	import { onMount } from 'svelte';
	import Clock from '@lucide/svelte/icons/clock';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import ScanBarcode from '@lucide/svelte/icons/scan-barcode';
	import Search from '@lucide/svelte/icons/search';
	import X from '@lucide/svelte/icons/x';
	import { afterNavigate, beforeNavigate, goto, invalidateAll } from '$app/navigation';
	import { navigating } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { BOOK_SORTS, searchBooks, type BookSort, type BookSummary } from '$lib/api/books';
	import { getPopularBooks } from '$lib/api/queries';
	import { publicRpc } from '$lib/api/rpc';
	import { resizeCover } from '$lib/api/books';
	import { resource } from '$lib/resource.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import { count } from '$lib/format';
	import { bookHref, profileHref, searchHref, tagHref } from '$lib/links';
	import { isNativeApp } from '$lib/native';
	import { diary } from '$lib/stores/diary.svelte';
	import { recent } from '$lib/stores/recent.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import BookRow from '$lib/components/BookRow.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import EssayRow from '$lib/components/EssayRow.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import ReviewRow from '$lib/components/ReviewRow.svelte';
	import { swap } from '$lib/motion';
	import ScanSheet from '$lib/components/ScanSheet.svelte';

	let { data } = $props();

	const TABS = [
		{ id: 'books', label: 'Books' },
		{ id: 'essays', label: 'Essays' },
		{ id: 'reviews', label: 'Reviews' },
		{ id: 'readers', label: 'Readers' }
	];

	// svelte-ignore state_referenced_locally
	let text = $state(data.query);
	let input = $state<HTMLInputElement>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	const busy = $derived(navigating.to?.route.id === '/search');

	let scanning = $state(false);
	let canScan = $state(false);

	$effect(() => void diary.need(auth.userId));
	onMount(() => {
		recent.load();
		canScan = 'BarcodeDetector' in window && matchMedia('(pointer: coarse)').matches && !isNativeApp();
		if (!data.query && matchMedia('(pointer: fine)').matches) input?.focus();
		return () => clearTimeout(timer);
	});
	// Back, Forward and links into this page change the query from outside the box.
	afterNavigate(() => {
		if (document.activeElement !== input) text = data.query;
	});

	function submit(replace: boolean) {
		clearTimeout(timer);
		if (!replace) {
			recent.add(text);
			if (/^#\S/.test(text.trim())) return void goto(tagHref(text.trim().slice(1)));
		}
		if (text.trim() === data.query) return;
		void goto(searchHref(text, data.scope, data.sort), { replaceState: replace, keepFocus: true, noScroll: true });
	}
	function oninput() {
		clearTimeout(timer);
		timer = setTimeout(() => submit(true), 350);
	}

	function search(query: string) {
		text = query;
		submit(false);
	}
	// A search that led somewhere is worth keeping, however it was typed.
	beforeNavigate(({ to }) => {
		if (to && to.route.id !== '/search' && data.query) recent.add(data.query);
	});

	/** Something to pick up before a word is typed. */
	const popular = resource(() => (!data.query && data.scope === 'books') || null, () => getPopularBooks(publicRpc(fetch)));
	const results = $derived(data.results);
	let extra = $state.raw<{ of: unknown; items: BookSummary[]; page: number; more: boolean } | null>(null);
	const live = $derived(extra && extra.of === results ? extra : null);
	const books = $derived.by(() => {
		if (results?.scope !== 'books') return [];
		// Pages of a live index overlap when it changes between requests.
		const seen = new Set<string>();
		return [...results.items, ...(live?.items ?? [])].filter((b) => !seen.has(b.olid) && seen.add(b.olid));
	});

	async function more() {
		const of = results;
		if (of?.scope !== 'books') return;
		const next = await searchBooks(fetch, data.query, (live?.page ?? 1) + 1, data.sort);
		if (results === of) extra = { of, items: [...(live?.items ?? []), ...next.items], page: next.page, more: next.hasMore };
	}
</script>

<Meta title={data.query ? `“${data.query}”` : 'Search'} description="Search books, essays, reviews and readers." noindex />

<div class="shell page">
	<h1 class="sr-only">Search</h1>
	<form role="search" action="/search" onsubmit={(e) => (e.preventDefault(), submit(false), input?.blur())}>
		{#if busy}<LoaderCircle class="spin" size={18} />{:else}<Search size={18} />{/if}
		<input
			bind:this={input}
			bind:value={text}
			{oninput}
			type="search"
			name="q"
			placeholder={data.scope === 'books' ? 'Title, author or ISBN' : `Search ${data.scope}`}
			aria-label="Search"
			autocomplete="off"
			enterkeyhint="search"
		/>
		{#if text}<button type="button" class="iconbtn" aria-label="Clear" in:swap onclick={() => ((text = ''), submit(true), input?.focus())}><X size={16} /></button>
		{:else if canScan}<button type="button" class="iconbtn" aria-label="Scan a barcode" onclick={() => (scanning = true)}><ScanBarcode size={20} /></button>{/if}
	</form>
	<nav class="tabs" aria-label="Search in">
		{#each TABS as { id, label } (id)}
			<a href={searchHref(text, id, data.sort)} aria-current={data.scope === id ? 'page' : undefined} data-sveltekit-replacestate data-sveltekit-noscroll>{label}</a>
		{/each}
	</nav>

	<div class={{ stale: busy }} aria-live="polite">
		{#if data.problem}
			<LoadError message={data.problem} retry={() => void invalidateAll()} />
		{:else if !results}
			{#if recent.items.length}
				<h2 class="section-title recents">Recent <button type="button" onclick={recent.clear}>Clear</button></h2>
				<ul>{#each recent.items as query (query)}<li><button type="button" class="recent" onclick={() => search(query)}><span class="tile"><Clock size={16} /></span>{query}</button></li>{/each}</ul>
			{:else}
				{#if data.scope === 'books'}
					{#if !popular.data?.length}<Empty title="Find a book" body="Search Open Library by title, author or ISBN. A few words are enough.">
						<a class="btn" href="/books">Browse books</a>
						{#if auth.signedIn}<a class="btn" href="/shelf">Your shelf</a>{/if}
					</Empty>{/if}
				{:else if data.scope === 'reviews'}
					<Empty title="Find a review" body="Try a book title or a few words from a review.">
						<a class="btn" href="/books#reviews">Latest reviews</a>
					</Empty>
				{:else if data.scope === 'essays'}
					<Empty title="Find an essay" body="Search by title or enter # followed by a topic and press Enter.">
						<a class="btn" href="/">Browse essays</a>
						{#if auth.signedIn}<a class="btn" href="/saved">Saved essays</a>{/if}
					</Empty>
				{:else}
					<Empty title="Find a reader" body="Enter a username to find their profile, essays and reviews.">
						<a class="btn" href="/">Explore the feed</a>
					</Empty>
				{/if}
			{/if}
			{#if popular.data?.length && data.scope === 'books'}
				<h2 class="section-title recents">Popular here <a href="/books">Browse books</a></h2>
				<ul class="popular">
					{#each popular.data as book, i (book.bookId)}
						<li class="arrive" style:--i={i}><a href={bookHref(book.bookId)} aria-label={book.title} title={book.title}><Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} author={book.bookAuthor} /></a></li>
					{/each}
				</ul>
			{/if}
		{:else if !results.items.length}
			<Empty title="Nothing found" body={results.scope === 'books' ? 'Check the spelling, or try just the title or just the author.' : `No ${data.scope} match “${data.query}”.`} />
		{:else if results.scope === 'books'}
			<div class="total">
				<p>{results.near ? 'Nothing matches exactly. These come closest.' : count(results.total, 'book')}</p>
				{#if !results.near && results.total > 1}
					<label>
						<span class="sr-only">Sort by</span>
						<select value={data.sort} onchange={(e) => goto(searchHref(text, 'books', e.currentTarget.value as BookSort), { replaceState: true, noScroll: true, keepFocus: true })}>
							{#each Object.entries(BOOK_SORTS) as [id, label] (id)}<option value={id}>{label}</option>{/each}
						</select>
					</label>
				{/if}
			</div>
			<ul class="books">{#each books as book (book.olid)}<BookRow {book} />{/each}</ul>
			<LoadMore more={live ? live.more : results.hasMore} load={more} />
		{:else if results.scope === 'essays'}
			<div class="rows">{#each results.items as essay (essay.id)}<EssayRow {essay} author={essay.author} />{/each}</div>
		{:else if results.scope === 'reviews'}
			<div class="rows">{#each results.items as review (review.id)}<ReviewRow log={review} author={review.author} />{/each}</div>
		{:else}
			<ul class="rows">
				{#each results.items as reader (reader.userId)}
					<li>
						<a class="reader" href={profileHref(reader.username)}>
							<Avatar of={reader} size={48} />
							<b>{reader.username}</b>
							<span>{count(reader.essayCount, 'essay')}, {count(reader.logCount, 'book')}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>

{#if scanning}
	<ScanSheet
		onclose={() => (scanning = false)}
		onfound={(isbn) => {
			scanning = false;
			search(isbn);
		}}
	/>
{/if}

<style>
	.page {
		max-width: 64rem;
	}
	form {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		height: 4rem;
		margin-block: 1.5rem 0.75rem;
		padding-inline: 1.375rem 0.75rem;
		border-radius: 99px;
		background: var(--surf);
		color: var(--hint);
		transition: background-color 0.25s, box-shadow 0.25s;
	}
	form:focus-within {
		background: var(--card);
		box-shadow: 0 0 0 1px var(--lilac), 0 0 0 5px var(--lilac-tint);
	}
	form :global(svg) {
		flex: none;
	}
	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		font: 400 1.5rem var(--title);
		letter-spacing: -0.018em;
		color: var(--ink);
		outline: none;
		appearance: none;
	}
	@media (pointer: coarse) {
		input {
			font-size: 1.25rem !important;
		}
	}
	@media (max-width: 599px) {
		form {
			height: 3.5rem;
			margin-top: 1rem;
			padding-inline: 1.125rem 0.375rem;
		}
	}
	input::-webkit-search-cancel-button {
		display: none;
	}
	.page > div {
		transition: opacity 0.25s;
	}
	.stale {
		opacity: 0.45;
		transition-delay: 0.15s;
	}
	.total {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 2.75rem;
		padding-top: 0.75rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	select {
		appearance: none;
		font-size: 0.8125rem !important;
		text-align: right;
		cursor: pointer;
	}
	select:hover {
		color: var(--ink);
	}
	.recents {
		margin-top: 2rem;
	}
	.popular {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(clamp(4.5rem, 20vw, 8.5rem), 1fr));
		gap: clamp(0.75rem, 2vw, 1.5rem);
	}
	.recent {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		width: 100%;
		min-height: 3.25rem;
		font: 430 1.125rem var(--title);
		letter-spacing: -0.012em;
		text-align: left;
	}
	.recent:hover .tile {
		scale: 1.08;
		rotate: -12deg;
	}
	.reader {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding-block: 1rem;
	}
	.reader :global(.avatar) {
		transition: scale 0.35s var(--spring);
	}
	.reader:hover :global(.avatar) {
		scale: 1.07;
	}
	.reader b {
		font: 430 1.25rem/1.2 var(--title);
		letter-spacing: -0.015em;
	}
	.reader span:last-child {
		margin-left: auto;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	@media (min-width: 900px) {
		.books {
			display: grid;
			grid-template-columns: 1fr 1fr;
			column-gap: 3rem;
		}
	}
</style>
