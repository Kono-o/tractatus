<script lang="ts">
	import { auth } from '$lib/api/auth.svelte';
	import { followingFeed, getFeed } from '$lib/api/queries';
	import { publicRpc } from '$lib/api/rpc';
	import { resizeCover } from '$lib/api/books';
	import { count, shortDate } from '$lib/format';
	import { bookHref, reviewHref } from '$lib/links';
	import { resource } from '$lib/resource.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { pager } from '$lib/feed.svelte';
	import BookFinder from '$lib/components/BookFinder.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import ListCard from '$lib/components/ListCard.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import ReviewRow from '$lib/components/ReviewRow.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import LogMarks from '$lib/components/LogMarks.svelte';

	let { data: loaded } = $props();
	const data = $derived(loaded.view.value);
	const feed = pager(
		() => loaded.view, 'feed',
		(cursor) => getFeed(publicRpc(fetch), { kind: 'log', limit: 20, cursor })
	);
	const lists = $derived(data.lists.filter((l) => l.bookCount && !social.blocks(l.author.userId)).slice(0, 3));
	/** An extra for those who follow someone. If it cannot be read, the page is whole without it. */
	const friends = resource(() => auth.userId, () => followingFeed({ kind: 'log', limit: 12 }), 'friends/');
	const theirs = $derived((friends.data?.items ?? []).flatMap((i) => (i.kind === 'log' && !social.blocks(i.author.userId) ? [i] : [])).slice(0, 6));
</script>

<Meta title="Books" image="/api/og?of=books" description="What readers on Tractatus are finishing, and what they made of it." />

<div class="shell">
	<header class="pagehead">
		<div>
			<h1>Books</h1>
			<p>What readers here are finishing, and what they made of it.</p>
		</div>
	</header>
	<BookFinder ideas={data.popular.slice(0, 6).map((book) => book.title)} />
	{#if theirs.length || (friends.loading && !friends.data && !social.alone)}
		<h2 class="section-title">From readers you follow <a href="/?feed=following">All activity</a></h2>
		{#if !theirs.length}<div class="popular coming" style:--columns={6} role="status" aria-label="Loading">{#each { length: 6 }, i (i)}<i style:--i={i}></i>{/each}</div>
		{:else}<ul class="popular" style:--columns={6}>
			{#each theirs as log (log.id)}
				<li>
					<a href={reviewHref(log.author.username, log.bookId)}>
						<Cover src={resizeCover(log.coverUrl, 'M')} title={log.title} author={log.bookAuthor} />
						<span class="sr-only">{log.title}</span>
						<span class="reader"><Avatar of={log.author} size={20} />@{log.author.username}</span>
						<LogMarks {log} compact />
						<span>{shortDate(log.endDate ?? log.createdAt)}</span>
					</a>
				</li>
			{/each}
		</ul>{/if}
	{/if}
	{#if data.popular.length > 3}
		<h2 class="section-title">Popular here</h2>
		<ul class="popular" style:--columns={Math.min(6, data.popular.length)}>
			{#each data.popular as book (book.bookId)}
				<li>
					<a href={bookHref(book.bookId)}>
						<Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} author={book.bookAuthor} />
						<b>{book.title}</b>
						<span>{count(book.readers, 'reader')}{book.average ? `, ${book.average} ★` : ''}</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
	{#if lists.length}
		<h2 class="section-title">Lists</h2>
		<div class="lists">{#each lists as list (list.id)}<ListCard {list} />{/each}</div>
	{/if}
	<h2 class="section-title" id="reviews">Latest reviews</h2>
	<div class="grid">
		{#each feed.items as item (item.id)}
			{#if item.kind === 'log' && !social.blocks(item.author.userId)}<ReviewRow log={item} author={item.author} />{/if}
		{/each}
	</div>
	{#if !feed.items.length}<Empty title="No books logged yet" body="Find one you have read and say what you thought." />{/if}
	<LoadMore more={feed.more} load={feed.load} />
</div>

<style>
	.shell > :global(form) {
		margin-bottom: 0.5rem;
	}
	.section-title {
		padding-top: 0.75rem;
		scroll-margin-top: calc(var(--header-h) + var(--safe-top));
	}
	.popular {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 6.5rem;
		gap: 0.875rem;
		margin-inline: calc(var(--pad) * -1);
		padding: 0.25rem var(--pad) 1rem;
		overflow-x: auto;
		scroll-snap-type: x proximity;
		scroll-padding-inline: var(--pad);
		scrollbar-width: none;
	}
	.popular li {
		/* Keeps the hidden titles inside the strip; loose, they widen the page. */
		position: relative;
		scroll-snap-align: start;
	}
	.popular b,
	.popular span {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.popular b {
		margin-top: 0.5rem;
		font: 430 1rem/1.3 var(--title);
		letter-spacing: -0.012em;
	}
	.popular span {
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.popular .reader {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		margin-block: 0.5rem 0.25rem;
		font-weight: 500;
		color: var(--ink);
	}
	.popular a > span:last-child { margin-top: 0.25rem; }
	/* As tall as what is on its way: the cover, whose it was, the marks and the day. */
	.coming i {
		display: block;
		aspect-ratio: 2 / 3;
		margin-bottom: 4.375rem;
		border-radius: 4px;
		background: var(--raised);
		animation: dim 1.8s ease-in-out calc(var(--i) * 0.12s) infinite;
	}
	.lists {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: min(17rem, 78vw);
		gap: 1.25rem;
		margin-inline: calc(var(--pad) * -1);
		padding: 0.25rem var(--pad) 1rem;
		overflow-x: auto;
		scroll-snap-type: x proximity;
		scroll-padding-inline: var(--pad);
		scrollbar-width: none;
	}
	.lists > :global(*) {
		scroll-snap-align: start;
	}
	.grid > :global(:first-child) {
		border-top: 0;
		padding-top: 0.5rem;
	}
	.grid > :global(*) {
		border-top: 1px solid;
		border-image: var(--hair);
	}
	@media (min-width: 900px) {
		.section-title { padding-top: 1.75rem; padding-bottom: 1rem; }
		.lists {
			grid-auto-flow: row;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 3rem;
			margin-inline: 0;
			padding-inline: 0;
			overflow: visible;
		}
		.popular {
			grid-auto-flow: row;
			grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
			gap: 1.75rem 1.5rem;
			margin-inline: 0;
			padding-inline: 0;
			overflow: visible;
		}
		.grid > :global(:nth-child(2)) {
			border-top: 0;
			padding-top: 0.5rem;
		}
		.grid {
			display: grid;
			grid-template-columns: 1fr 1fr;
			column-gap: clamp(3rem, 6vw, 5.5rem);
		}
	}
</style>
