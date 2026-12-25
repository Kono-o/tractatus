<script lang="ts">
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { BOOK_SORTS, getAuthor, type BookSummary } from '$lib/api/books';
	import { count } from '$lib/format';
	import { authorHref } from '$lib/links';
	import { diary } from '$lib/stores/diary.svelte';
	import BookRow from '$lib/components/BookRow.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';

	let { data } = $props();
	const author = $derived(data.author);
	const years = $derived([author.born, author.died].some(Boolean) ? `${author.born ?? '?'} – ${author.died ?? ''}` : '');
	let expanded = $state(false);

	let extra = $state.raw<{ of: unknown; items: BookSummary[]; page: number; more: boolean } | null>(null);
	const live = $derived(extra?.of === author ? extra : null);
	const books = $derived.by(() => {
		const seen = new Set<string>();
		return [...author.books.items, ...(live?.items ?? [])].filter((b) => !seen.has(b.olid) && seen.add(b.olid));
	});
	const read = $derived(books.filter((b) => diary.of(b.olid)?.endDate).length);

	$effect(() => void diary.need(auth.userId));

	async function more() {
		const of = author;
		const { books: next } = await getAuthor(fetch, of.id, (live?.page ?? 1) + 1, data.sort);
		if (author === of) extra = { of, items: [...(live?.items ?? []), ...next.items], page: next.page, more: next.hasMore };
	}
</script>

<Meta title={author.name} description={author.bio || `Books by ${author.name} on Tractatus.`} type="profile" schema={{ '@type': 'Person', name: author.name, sameAs: `https://openlibrary.org/authors/${author.id}` }} />

<div class="shell page">
	<header>
		{#if author.photo}<img src={author.photo} alt="" width="96" height="128" onerror={(e) => (e.currentTarget as HTMLElement).remove()} />{/if}
		<div>
			<h1>{author.name}</h1>
			<p class="facts">
				{#if years}<span>{years.trim()}</span>{/if}
				<span>{count(author.books.total, 'book')}</span>
				{#if read}<span>You have read {read}</span>{/if}
				<a href="https://openlibrary.org/authors/{author.id}" target="_blank" rel="noopener">Open Library <ExternalLink size={11} /></a>
			</p>
		</div>
	</header>
	{#if author.bio}
		{const long = $derived(author.bio.length > 320)}
		<p class={['bio', { clamped: long && !expanded }]}>{author.bio}</p>
		{#if long}<button type="button" class="link more" onclick={() => (expanded = !expanded)}>{expanded ? 'Less' : 'More'}</button>{/if}
	{/if}
	<div class="tabs" role="group" aria-label="Sort by">
		{#each ['popular', 'new', 'old'] as const as id (id)}
			<button type="button" aria-current={data.sort === id ? 'true' : undefined} onclick={() => goto(`${authorHref(author.id)}${id === 'popular' ? '' : `?sort=${id}`}`, { replaceState: true, noScroll: true, keepFocus: true })}>{BOOK_SORTS[id]}</button>
		{/each}
	</div>
	<ul class="books">{#each books as book (book.olid)}<BookRow {book} showAuthor={false} />{/each}</ul>
	<LoadMore more={live ? live.more : author.books.hasMore} load={more} />
</div>

<style>
	.page {
		max-width: 60rem;
		padding-top: 1.75rem;
	}
	header {
		display: flex;
		align-items: center;
		gap: 1.25rem;
	}
	img {
		width: 4.5rem;
		height: 6rem;
		flex: none;
		object-fit: cover;
		border-radius: 6px;
	}
	h1 {
		font-size: clamp(1.625rem, 1.2rem + 2vw, 2.5rem);
		line-height: 1.12;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.125rem 1rem;
		margin-top: 0.5rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.facts a {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
	}
	.facts a:hover {
		color: var(--ink);
	}
	.bio {
		max-width: 42rem;
		margin-top: 1.25rem;
		font: 400 1rem/1.7 var(--ss);
		color: var(--muted);
		white-space: pre-line;
	}
	.clamped {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		overflow: hidden;
	}
	.more {
		margin-top: 0.5rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.tabs {
		margin-top: 1.5rem;
	}
	@media (min-width: 900px) {
		.page {
			padding-top: 3rem;
		}
		img {
			width: 6rem;
			height: 8rem;
		}
		.books {
			display: grid;
			grid-template-columns: 1fr 1fr;
			column-gap: 3rem;
		}
	}
</style>
