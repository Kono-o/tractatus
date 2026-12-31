<script lang="ts">
	import { onMount } from 'svelte';
	import Clock from '@lucide/svelte/icons/clock';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import LibraryBig from '@lucide/svelte/icons/library-big';
	import Newspaper from '@lucide/svelte/icons/newspaper';
	import Star from '@lucide/svelte/icons/star';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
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
	import { turned } from '$lib/motion';
	import { took } from '$lib/pace';
	import { diary } from '$lib/stores/diary.svelte';
	import { recent } from '$lib/stores/recent.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import BookRow from '$lib/components/BookRow.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import EssayRow from '$lib/components/EssayRow.svelte';
	import Finding from '$lib/components/Finding.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import ReviewRow from '$lib/components/ReviewRow.svelte';
	import SearchField from '$lib/components/SearchField.svelte';

	let { data: loaded } = $props();
	const data = $derived(loaded.view.value);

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
	/** Books come from outside and take a while. What is here already is back before this shows. */
	const fetching = $derived(busy && (navigating.to?.url.searchParams.get('in') ?? 'books') === 'books' && Boolean(navigating.to?.url.searchParams.get('q')));
	let waiting = $state(false);
	let began = $state(0);
	$effect(() => {
		if (!fetching) return;
		began = performance.now();
		const timer = setTimeout(() => (waiting = true), 140);
		return () => {
			clearTimeout(timer);
			waiting = false;
			took('search', performance.now() - began);
		};
	});

	$effect(() => void diary.need(auth.userId));
	onMount(() => {
		recent.load();
		if (!data.query && matchMedia('(pointer: fine)').matches) input?.focus();
		return () => clearTimeout(timer);
	});
	// Back, Forward and links into this page change the query from outside the box.
	afterNavigate(({ type }) => {
		if (type === 'popstate' || document.activeElement !== input) text = data.query;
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
	beforeNavigate(({ to, type }) => {
		if (type === 'popstate' || to?.route.id !== '/search') clearTimeout(timer);
		if (to && to.route.id !== '/search' && data.query) recent.add(data.query);
	});

	/** Something to pick up before a word is typed. */
	const popular = resource(() => (!data.query && data.scope === 'books') || null, () => getPopularBooks(publicRpc(fetch)), 'popular/');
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
		if (results === of) extra = { of, items: [...(live?.items ?? []), ...next.items], page: next.page, more: next.hasMore && next.items.length > 0 && next.page > (live?.page ?? 1) };
	}
</script>

<Meta title={data.query ? `“${data.query}”` : 'Search'} description="Search books, essays, reviews and readers." noindex />

<div class="shell page">
	<h1 class="sr-only">Search</h1>
	<form role="search" action="/search" onsubmit={(e) => (e.preventDefault(), submit(false), input?.blur())}>
		<SearchField
			bind:input
			bind:value={text}
			{oninput}
			{busy}
			name="q"
			label="Search"
			placeholder={data.scope === 'books' ? 'Title, author or ISBN' : `Search ${data.scope}`}
			onclear={() => submit(true)}
			onscan={data.scope === 'books' ? search : undefined}
		/>
	</form>
	<nav class="tabs" aria-label="Search in">
		{#each TABS as { id, label } (id)}
			<a href={searchHref(text, id, data.sort)} aria-current={data.scope === id ? 'page' : undefined} data-sveltekit-replacestate data-sveltekit-noscroll>{label}</a>
		{/each}
	</nav>

	<div class={{ stale: busy && !fetching }} aria-live="polite" {@attach turned(() => TABS.findIndex(({ id }) => id === data.scope))}>
		{#if waiting}<Finding {began} rows={8} wide />
		{:else if data.problem}
			<LoadError message={data.problem} away="Searching needs a connection. Your diary, your shelf and your saved essays are still here." retry={() => void loaded.view.refresh()} />
		{:else if !results}
			{#if recent.items.length}
				<h2 class="section-title recents">Recent <button type="button" onclick={recent.clear}>Clear</button></h2>
				<ul>{#each recent.items as query (query)}<li><button type="button" class="recent" onclick={() => search(query)}><span class="tile"><Clock size={16} /></span>{query}</button></li>{/each}</ul>
			{:else}
				{#if data.scope === 'books'}
					{#if !popular.data?.length}<Empty title="Find a book" body="Search Open Library by title, author or ISBN. A few words are enough.">
						<a class="btn" href="/books"><BookOpen size={15} />Browse books</a>
						{#if auth.signedIn}<a class="btn" href="/shelf"><LibraryBig size={15} />Your shelf</a>{/if}
					</Empty>{/if}
				{:else if data.scope === 'reviews'}
					<Empty title="Find a review" body="Try a book title or a few words from a review.">
						<a class="btn" href="/books#reviews"><Star size={15} />Latest reviews</a>
					</Empty>
				{:else if data.scope === 'essays'}
					<Empty title="Find an essay" body="Search by title or enter # followed by a topic and press Enter.">
						<a class="btn" href="/"><Newspaper size={15} />Browse essays</a>
						{#if auth.signedIn}<a class="btn" href="/saved"><Bookmark size={15} />Saved essays</a>{/if}
					</Empty>
				{:else}
					<Empty title="Find a reader" body="Enter a username to find their profile, essays and reviews.">
						<a class="btn" href="/"><Newspaper size={15} />Explore the feed</a>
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
			<ul class="books">{#each books as book, i (book.olid)}<BookRow {book} i={i % 24} />{/each}</ul>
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
							<b>@{reader.username}</b>
							<span>{count(reader.essayCount, 'essay')}, {count(reader.logCount, 'book')}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>

<style>
	.page {
		max-width: 64rem;
	}
	form {
		margin-block: 1.25rem 0.625rem;
	}
	@media (max-width: 599px) {
		form {
			margin-top: 0.5rem;
		}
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
		padding-top: 0.25rem;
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
		margin-top: 1rem;
	}
	.popular {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(clamp(4.5rem, 20vw, 8.5rem), 1fr));
		gap: clamp(0.75rem, 2vw, 1.5rem);
	}
	/* One row to push along, not a second one with a single book in it. */
	@media (max-width: 639px) {
		.popular {
			grid: auto / auto-flow 5.75rem;
			margin-inline: calc(-1 * var(--pad));
			padding: 0.25rem var(--pad) 1rem;
			overflow-x: auto;
			overscroll-behavior-x: contain;
			scrollbar-width: none;
		}
	}
	.recent {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		width: 100%;
		min-height: 2.75rem;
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
		padding-block: 0.625rem;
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
