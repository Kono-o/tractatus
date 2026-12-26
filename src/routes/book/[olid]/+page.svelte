<script lang="ts">
	import BookOpen from '@lucide/svelte/icons/book-open';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import ListPlus from '@lucide/svelte/icons/list-plus';
	import Share2 from '@lucide/svelte/icons/share-2';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import FileText from '@lucide/svelte/icons/file-text';
	import { auth } from '$lib/api/auth.svelte';
	import { coverIndex, coverUrl, getAuthor, resizeCover } from '$lib/api/books';
	import { faceOf } from '$lib/covers';
	import { count, stamp } from '$lib/format';
	import { flip } from 'svelte/animate';
	import { authorHref, bookHref, searchHref } from '$lib/links';
	import { resource } from '$lib/resource.svelte';
	import { diary } from '$lib/stores/diary.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { readyToShare, share, type Sharing } from '$lib/share';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import BookPreview from '$lib/components/BookPreview.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Ratings from '$lib/components/Ratings.svelte';
	import ReadingCard from '$lib/components/ReadingCard.svelte';
	import ReviewRow from '$lib/components/ReviewRow.svelte';
	import ShelfButton from '$lib/components/ShelfButton.svelte';
	import Stars from '$lib/components/Stars.svelte';

	let { data: loaded } = $props();
	const data = $derived(loaded.view.value);
	const face = $derived(faceOf(data.book.olid));
	const book = $derived(face ? { ...data.book, cover: face, coverI: coverIndex(face) } : data.book);
	const reviews = $derived(data.community.reviews);
	const stats = $derived(data.stats);
	const average = $derived(stats?.average ?? 0);
	const target = $derived({ bookId: book.olid, title: book.title, bookAuthor: book.author, coverUrl: resizeCover(book.cover, 'M') });
	const sharing = (): Sharing => [bookHref(book.olid), book.title, data.community.reviewCount];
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
		async () => (await getAuthor(fetch, book.authorId!)).books.items,
		'author/'
	);
	const more = $derived((others.data ?? []).filter((b) => b.olid !== book.olid && b.coverI).slice(0, 6));

	let seen = dialogs.logsRevision;
	$effect(() => {
		if (dialogs.logsRevision !== seen) {
			seen = dialogs.logsRevision;
			void loaded.view.refresh();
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
	image="/api/og/book/{book.olid}?v={stamp(data.community.reviewCount, data.community.reviews.map((review) => review.rating))}"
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
	<div class="cover jacket">
		{#key book.olid}<BookPreview {book} reviews={shown} />{/key}
	</div>

	<div class="head">
		<h1>{book.title}</h1>
		{#if book.author}<p class="by"><a href={book.authorId ? authorHref(book.authorId) : searchHref(book.author)}>{book.author}</a></p>{/if}
		{#if book.originalTitle}<p class="original" lang="">{book.originalTitle}</p>{/if}
		<p class="facts">
			{#if book.year}<span><CalendarDays size={14} />{book.year}</span>{/if}
			{#if book.pages}<span><FileText size={14} />{count(book.pages, 'page')}</span>{/if}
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
			<button type="button" class="btn btn--quiet" onclick={() => share(...sharing())} {@attach readyToShare(sharing)}><Share2 size={15} />Share</button>
		</div>
	</div>

	<div class="body">
		{#if book.description}
			{const long = $derived(book.description.length > 420)}
			<p class={['description', { long, expanded }]}>{book.description}</p>
			{#if long}<button type="button" class="link more" onclick={() => (expanded = !expanded)}>{expanded ? 'Less' : 'More'}<ChevronDown size={14} /></button>{/if}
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
					{#key book.olid}<Ratings {stats} />{/key}
				{/if}
				<p>
					{#if stats.ratings && stats.ratings <= 2}<span><b>{average.toFixed(1)}</b> from {count(stats.ratings, 'rating')}</span>{/if}
					{#if stats.reading}<span class="now"><BookOpen size={14} /><b>{stats.reading}</b> reading now</span>{/if}
					{#if stats.onShelves}<span><Bookmark size={14} /><b>{stats.onShelves}</b> {stats.onShelves === 1 ? 'wants' : 'want'} to read it</span>{/if}
				</p>
			</div>
		{/if}
		<div class="rows">
			{#each shown as review (review.id)}
				<div animate:flip={{ duration: 350 }}><ReviewRow log={{ ...review, bookId: book.olid }} author={review.author} showBook={false} /></div>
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
		<p class="source"><a href="https://openlibrary.org/works/{book.olid}" target="_blank" rel="noopener">Details from Open Library <ExternalLink size={12} /></a></p>
	</div>
</div>

<style>
	.layout {
		display: grid;
		grid-template-columns: 7.5rem minmax(0, 1fr);
		gap: 1.125rem 1.25rem;
		padding-block: 1.25rem;
	}
	.head {
		align-self: center;
	}
	h1 {
		font-size: clamp(1.75rem, 1.1rem + 2.9vw, 3.25rem);
		font-weight: 380;
		line-height: 1.04;
		letter-spacing: -0.028em;
	}
	.by {
		margin-top: 0.375rem;
		font-size: 1rem;
		color: var(--muted);
	}
	.by a:hover {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.125rem 0.875rem;
		margin-top: 0.5rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.facts span,
	.stats span {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}
	/* Somebody is at it at this moment. */
	.now :global(svg) {
		color: var(--sky);
	}
	@media (prefers-reduced-motion: no-preference) {
		.now :global(svg) { animation: breathe 3s ease-in-out infinite; }
	}
	@keyframes breathe {
		50% { opacity: 0.45; }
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
	.yours {
		align-self: center;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.original {
		margin-top: 0.125rem;
		font: italic 400 1rem var(--text);
		color: var(--hint);
	}
	.section-title select {
		appearance: none;
		font: 450 0.8125rem var(--ui) !important;
		letter-spacing: 0;
		text-align: right;
		color: var(--hint);
		cursor: pointer;
	}
	.section-title select:hover { color: var(--ink); }
	.others {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 6rem;
		gap: 1rem;
		margin-inline: calc(var(--pad) * -1);
		padding: 0.25rem var(--pad) 1rem;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.others b {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		margin-top: 0.625rem;
		font: 430 0.9375rem/1.25 var(--title);
	}
	.source {
		margin-top: 1.25rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.source a {
		display: inline-flex;
		align-items: center;
		gap: 0.3125rem;
	}
	.source a:hover {
		color: var(--ink);
	}
	.description {
		font: 400 1.125rem/1.5 var(--text);
		color: var(--muted);
		white-space: pre-line;
	}
	/* A long blurb opens the rest of the way instead of appearing all at once. */
	.long {
		max-height: 10.8rem;
		overflow: hidden;
		mask-image: linear-gradient(#000 60%, transparent);
		mask-size: 100% 100%;
		transition: max-height 0.5s var(--ease), mask-size 0.5s;
	}
	.long.expanded {
		max-height: 200rem;
		mask-size: 100% 300%;
		transition: max-height 1.4s ease-in, mask-size 0.5s;
	}
	.more {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		margin-top: 0.5rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.more:hover { color: var(--ink); }
	.subjects {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		margin-top: 0.875rem;
	}
	.subjects a {
		display: block;
		padding: 0.25rem 0.6875rem;
		border-radius: 99px;
		background: var(--btn);
		font: 480 0.8125rem/1.4 var(--ui);
		color: var(--muted);
		transition: background-color 0.2s, color 0.2s;
	}
	.subjects a:hover {
		background: var(--sky-tint);
		color: var(--sky);
	}
	.section-title {
		margin-top: 1.75rem;
		font-size: 1.375rem;
	}
	.stats {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: 0.75rem 2.5rem;
		padding-block: 0.25rem 1rem;
		border-bottom: 1px solid;
		border-image: var(--hair);
	}
	.stats > :global(.ratings) { flex: 1 1 18rem; }
	.stats p:empty { display: none; }
	.stats p {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.25rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.stats b {
		font-weight: 560;
		color: var(--ink);
	}
	.none {
		padding-block: 1rem;
		color: var(--hint);
	}
	.none button { color: var(--ink); }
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
			background: var(--bg);
		}
		/* What scrolls under it is gone before it gets there, as over the bar it stands on. */
		.primary.dock::before {
			content: '';
			position: absolute;
			inset: auto 0 100%;
			height: 1.75rem;
			background: linear-gradient(transparent, var(--bg));
			pointer-events: none;
		}
		.primary.dock > :global(.btn) { flex: 1; min-height: 2.875rem; padding-inline: 0.5rem; }
		.minor { flex-wrap: nowrap; justify-content: space-between; }
		.minor .btn { flex: 1; min-width: 0; padding-inline: 0.25rem; font-size: 0.8125rem; }
		.minor .btn :global(svg) { width: 16px; }
		:global(html:has(.primary.dock)) {
			--dock: 3.625rem;
			scroll-padding-bottom: calc(var(--tabbar-h) + var(--safe-bottom) + 4.5rem);
		}
	}
	@media (min-width: 900px) {
		.layout {
			grid-template-columns: 16rem minmax(0, 1fr);
			grid-template-rows: auto auto 1fr;
			column-gap: clamp(3rem, 6vw, 5rem);
			max-width: 70rem;
			padding-block: 3.5rem;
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
		.actions :global(.btn) { min-height: 2.625rem; }
		.minor {
			display: grid;
			justify-content: stretch;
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
			overflow: visible;
		}
		.body {
			grid-row: 2 / 4;
			max-width: 42rem;
		}
	}
</style>
