<script lang="ts">
	import BookOpen from '@lucide/svelte/icons/book-open';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import ListPlus from '@lucide/svelte/icons/list-plus';
	import Link2 from '@lucide/svelte/icons/link-2';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import { invalidateAll } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { coverUrl, getAuthor, resizeCover } from '$lib/api/books';
	import { count } from '$lib/format';
	import { authorHref, bookHref, searchHref } from '$lib/links';
	import { resource } from '$lib/resource.svelte';
	import { diary } from '$lib/stores/diary.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { share } from '$lib/share';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import BookPreview from '$lib/components/BookPreview.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import RatingFan from '$lib/components/RatingFan.svelte';
	import ReadingCard from '$lib/components/ReadingCard.svelte';
	import ReviewRow from '$lib/components/ReviewRow.svelte';
	import ShelfButton from '$lib/components/ShelfButton.svelte';
	import Stars from '$lib/components/Stars.svelte';

	let { data } = $props();
	const book = $derived(data.book);
	const reviews = $derived(data.community.reviews);
	const stats = $derived(data.stats);
	const average = $derived(stats?.average ?? 0);
	const target = $derived({ bookId: book.olid, title: book.title, bookAuthor: book.author, coverUrl: resizeCover(book.cover, 'M') });
	let expanded = $state(false);

	$effect(() => void diary.need(auth.userId));
	const mine = $derived(diary.of(book.olid));

	type Order = 'liked' | 'new' | 'high' | 'low';
	const ORDERS: Record<Order, string> = { liked: 'Most liked', new: 'Newest', high: 'Highest rated', low: 'Lowest rated' };
	let order = $state<Order>('liked');
	/** As it arrives: written ones first, then by date. */
	const shown = $derived.by(() => {
		const list = reviews.filter((r) => !social.blocks(r.author.userId));
		const by: Record<Order, (r: (typeof list)[number]) => number> = {
			liked: (r) => r.likeCount ?? 0,
			new: (r) => Date.parse(r.endDate ?? r.createdAt),
			high: (r) => r.rating ?? -1,
			low: (r) => -(r.rating ?? 9)
		};
		return list.sort((a, b) => Number(Boolean(b.review)) - Number(Boolean(a.review)) || by[order](b) - by[order](a));
	});

	// Only looked up in the browser: it can take a moment, and the page does not need it.
	const others = resource(
		() => book.authorId ?? null,
		async () => (await getAuthor(fetch, book.authorId!)).books.items
	);
	const more = $derived((others.data ?? []).filter((b) => b.olid !== book.olid && b.coverI).slice(0, 6));

	let seen = dialogs.logsRevision;
	$effect(() => {
		if (dialogs.logsRevision !== seen) {
			seen = dialogs.logsRevision;
			void invalidateAll();
		}
	});

	function log(reading = false) {
		if (dialogs.requireSignIn(auth.signedIn, 'Sign in to log this book in your diary.')) dialogs.editLog(target, mine, reading);
	}
	function addToList() {
		if (dialogs.requireSignIn(auth.signedIn, 'Sign in to make lists.')) dialogs.lists = target;
	}
</script>

<Meta
	title={book.author ? `${book.title} by ${book.author}` : book.title}
	description={book.description || `${count(data.community.reviewCount, 'review')} of ${book.title} on Tractatus.`}
	image="/api/og/book/{book.olid}?v={data.community.reviewCount}"
	imageAlt="{book.title}, book cover"
	type="book"
	schema={{
		'@type': 'Book',
		name: book.title,
		...(book.author ? { author: { '@type': 'Person', name: book.author } } : {}),
		sameAs: `https://openlibrary.org/works/${book.olid}`,
		...(stats?.ratings ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: average, ratingCount: stats.ratings, bestRating: 5, worstRating: 0.5 } } : {})
	}}
/>

<div class="shell layout">
	<div class="cover">
		{#key book.olid}<BookPreview {book} reviews={shown} />{/key}
	</div>

	<div class="head">
		<h1>{book.title}</h1>
		{#if book.author}<p class="by"><a href={book.authorId ? authorHref(book.authorId) : searchHref(book.author)}>{book.author}</a></p>{/if}
		{#if book.originalTitle}<p class="original" lang="">{book.originalTitle}</p>{/if}
		<p class="facts">
			{#if book.year}<span>{book.year}</span>{/if}
			{#if book.pages}<span>{count(book.pages, 'page')}</span>{/if}
			{#if average}<span class="avg"><Stars value={Math.round(average * 2) / 2} size={14} />{average.toFixed(1)}</span>{/if}
		</p>
	</div>

	<div class="actions">
		<div class={['primary', { dock: !mine || mine.endDate }]}>
			{#if mine && !mine.endDate}
				<div class="wide"><ReadingCard log={mine} showCover={false} /></div>
			{:else}
				<button type="button" class="btn btn--primary" onclick={() => log()}>
					{#if mine}<Pencil size={15} />Edit your log{:else}<Plus size={16} />Log this book{/if}
				</button>
			{/if}
			{#if mine?.rating}<p class="yours">You gave it <Stars value={mine.rating} size={13} /></p>
			{:else if !mine}<ShelfButton book={{ bookId: book.olid, title: book.title, bookAuthor: book.author, coverI: book.coverI, firstPublishYear: book.year }} />{/if}
		</div>
		<div class="minor">
			{#if !mine}<button type="button" class="btn btn--quiet" onclick={() => log(true)}><BookOpen size={15} />Start reading</button>{/if}
			<button type="button" class="btn btn--quiet" onclick={addToList}><ListPlus size={15} />Add to list</button>
			<button type="button" class="btn btn--quiet" onclick={() => share(bookHref(book.olid), book.title)}><Link2 size={15} />Share</button>
		</div>
	</div>

	<div class="body">
		{#if book.description}
			{const long = $derived(book.description.length > 420)}
			<p class={['description', { clamped: long && !expanded }]}>{book.description}</p>
			{#if long}<button type="button" class="link more" onclick={() => (expanded = !expanded)}>{expanded ? 'Less' : 'More'}</button>{/if}
		{/if}
		{#if book.subjects.length}
			<ul class="subjects">{#each book.subjects as subject (subject)}<li><a href={searchHref(subject)}>{subject}</a></li>{/each}</ul>
		{/if}

		<h2 class="section-title">
			{data.community.reviewCount ? count(data.community.reviewCount, 'reader') : 'Readers'}
			{#if reviews.filter((r) => r.review).length > 3}
				<select aria-label="Sort reviews" bind:value={order}>{#each Object.entries(ORDERS) as [id, label] (id)}<option value={id}>{label}</option>{/each}</select>
			{/if}
		</h2>
		{#if stats && (stats.ratings || stats.reading || stats.onShelves)}
			<div class="stats">
				{#if stats.ratings > 2}
					{#key book.olid}<RatingFan {stats} />{/key}
				{/if}
				<p>
					{#if stats.ratings && stats.ratings <= 2}<span><b>{average.toFixed(1)}</b> from {count(stats.ratings, 'rating')}</span>{/if}
					{#if stats.reading}<span><b>{stats.reading}</b> reading now</span>{/if}
					{#if stats.onShelves}<span><b>{stats.onShelves}</b> {stats.onShelves === 1 ? 'wants' : 'want'} to read it</span>{/if}
				</p>
			</div>
		{/if}
		<div class="rows">
			{#each shown as review (review.id)}
				<ReviewRow log={{ ...review, bookId: book.olid }} author={review.author} showBook={false} />
			{:else}
				<p class="none">Nobody here has logged this one yet. {#if !mine}<button type="button" class="link" onclick={() => log()}>Be the first</button>{/if}</p>
			{/each}
		</div>
		{#if more.length}
			<h2 class="section-title">More by {book.author?.split(', ')[0]} {#if book.authorId}<a href={authorHref(book.authorId)}>All books</a>{/if}</h2>
			<ul class="others">
				{#each more as other (other.olid)}
					<li><a href={bookHref(other.olid)}><Cover src={coverUrl(other.coverI, 'M')} title={other.title} /><b>{other.title}</b></a></li>
				{/each}
			</ul>
		{/if}
		<p class="source"><a href="https://openlibrary.org/works/{book.olid}" target="_blank" rel="noopener">Details from Open Library <ExternalLink size={11} /></a></p>
	</div>
</div>

<style>
	.layout {
		display: grid;
		grid-template-columns: 7rem minmax(0, 1fr);
		gap: 1.25rem;
		padding-block: 1.5rem;
	}
	.head {
		align-self: center;
	}
	h1 {
		font-size: clamp(1.375rem, 1rem + 2vw, 2.5rem);
		line-height: 1.12;
	}
	.by {
		margin-top: 0.375rem;
		color: var(--muted);
	}
	.by a:hover {
		text-decoration: underline;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.875rem;
		margin-top: 0.625rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.avg {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}
	.actions,
	.body {
		grid-column: 1 / -1;
	}
	.actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
	.primary { display: contents; }
	.primary > .wide, .actions > .minor {
		grid-column: 1 / -1;
	}
	.minor {
		display: flex;
		justify-content: center;
		flex-wrap: wrap;
	}
	.minor .btn {
		padding-inline: 0.75rem;
	}
	.yours {
		align-self: center;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.original {
		margin-top: 0.125rem;
		font: italic 400 0.875rem var(--ss);
		color: var(--hint);
	}
	.section-title select {
		font: 500 0.6875rem var(--ui) !important;
		letter-spacing: 0;
		text-align: right;
	}
	.others {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 5.5rem;
		gap: 1rem;
		margin-inline: calc(var(--pad) * -1);
		padding: 1rem var(--pad);
		overflow-x: auto;
		scrollbar-width: none;
	}
	.others b {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		margin-top: 0.5rem;
		font: 400 0.8125rem/1.3 var(--dm);
	}
	.source {
		margin-top: 2rem;
		font-size: 0.75rem;
		color: var(--hint);
	}
	.source a {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
	}
	.source a:hover {
		color: var(--ink);
	}
	.description {
		font: 400 1rem/1.7 var(--ss);
		color: var(--muted);
		white-space: pre-line;
	}
	.clamped {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 6;
		line-clamp: 6;
		overflow: hidden;
	}
	.more {
		margin-top: 0.5rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.subjects {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
		margin-top: 1rem;
		font-size: 0.75rem;
		color: var(--hint);
	}
	.subjects a:hover {
		color: var(--ink);
	}
	.section-title {
		margin-top: 2.25rem;
	}
	.section-title a {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
	}
	.stats {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.875rem 2rem;
		padding-block: 1.25rem;
		border-bottom: 1px solid var(--rule);
	}
	.stats p:empty { display: none; }
	.stats p {
		display: grid;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.stats b {
		font-weight: 600;
		color: var(--ink);
	}
	.none {
		padding-block: 1.5rem;
		color: var(--hint);
	}
	@media (max-width: 899px) {
		.actions { display: contents; }
		.primary.dock {
			display: flex;
			z-index: 10;
			grid-column: 1 / -1;
			order: 1;
			align-items: center;
			position: sticky;
			bottom: calc(var(--tabbar-h) + var(--safe-bottom));
			gap: 0.5rem;
			padding: 0.5rem var(--pad);
			margin-inline: calc(-1 * var(--pad));
			border-top: 1px solid var(--rule);
			background: var(--bg);
		}
		.primary.dock > :global(.btn) { flex: 1; min-height: 2.75rem; padding-inline: 0.5rem; }
		.minor { justify-content: space-between; }
		.minor .btn { padding-inline: 0.25rem; min-height: 2.75rem; }
		:global(html:has(.primary.dock)) {
			scroll-padding-bottom: calc(var(--tabbar-h) + var(--safe-bottom) + 4.5rem);
		}
	}
	@media (min-width: 900px) {
		.layout {
			grid-template-columns: 15rem minmax(0, 1fr);
			grid-template-rows: auto auto 1fr;
			column-gap: 4rem;
			max-width: 68rem;
			padding-block: 3rem;
		}
		.cover {
			grid-row: 1 / 3;
			grid-column: 1;
			align-self: start;
		}
		.head,
		.body {
			grid-column: 2;
		}
		.head {
			align-self: start;
			grid-row: 1;
		}
		.actions {
			grid-column: 1;
			grid-row: 3;
			grid-template-columns: minmax(0, 1fr);
			align-self: start;
			position: sticky;
			top: calc(var(--header-h) + 1.5rem);
		}
		.minor {
			display: grid;
			justify-content: stretch;
		}
		.minor .btn {
			justify-content: flex-start;
		}
		.yours {
			padding-block: 0.25rem;
			text-align: center;
		}
		.others {
			grid-auto-flow: row;
			grid-template-columns: repeat(6, minmax(0, 1fr));
			margin-inline: 0;
			padding-inline: 0;
		}
		.body {
			grid-row: 2 / 4;
			max-width: 42rem;
		}
	}
</style>
