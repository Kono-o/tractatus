<script lang="ts">
	import Share2 from '@lucide/svelte/icons/share-2';
	import Pencil from '@lucide/svelte/icons/pencil';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Check from '@lucide/svelte/icons/check';
	import { auth } from '$lib/api/auth.svelte';
	import { coverIndex, resizeCover } from '$lib/api/books';
	import { count, shortDate } from '$lib/format';
	import { bookHref, editListHref, listHref, profileHref } from '$lib/links';
	import { readyToShare, share, type Sharing } from '$lib/share';
	import { diary } from '$lib/stores/diary.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import PersonMenu from '$lib/components/PersonMenu.svelte';
	import ShelfButton from '$lib/components/ShelfButton.svelte';

	let { data: loaded } = $props();
	const data = $derived(loaded.view.value);
	const list = $derived(data.list);
	const sharing = (): Sharing => [listHref(list.author.username, list.slug), list.title, list.updatedAt];
	const author = $derived(list.author);
	const mine = $derived(auth.userId === author.userId);
	const read = $derived(list.books.filter((b) => diary.of(b.bookId)?.endDate).length);

	$effect(() => void diary.need(auth.userId));
</script>

<Meta
	title="{list.title}, a list by @{author.username}"
	description={list.description || list.books.slice(0, 8).map((b) => b.title).join(', ') || `A list by @${author.username}.`}
	image="/api/og/@{author.username}/list/{list.slug}?v={Date.parse(list.updatedAt)}"
	imageAlt="{list.title}, a list of books by @{author.username}"
	schema={{
		'@type': 'ItemList',
		name: list.title,
		numberOfItems: list.bookCount,
		itemListElement: list.books.slice(0, 50).map((b, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'Book', name: b.title, url: bookHref(b.bookId) } }))
	}}
/>

<div class="shell page">
	<header>
		<a class="who" href={profileHref(author.username)}><Avatar of={author} size={32} eager />@{author.username}</a>
		<h1>{list.title}</h1>
		{#if list.description}<p class="about">{list.description}</p>{/if}
		<div class="foot">
			<p>{count(list.bookCount, 'book')}, updated {shortDate(list.updatedAt)}{read ? `. You have read ${read}.` : ''}</p>
			{#if read}<span class={['through', { all: read === list.bookCount }]} style:--far={read / list.bookCount} aria-hidden="true"><i class="flow"></i></span>{/if}
			{#if mine}<a class="btn" href={editListHref(list.slug)}><Pencil size={15} />Edit</a>{/if}
			<button type="button" class="btn" onclick={() => share(...sharing())} {@attach readyToShare(sharing)}><Share2 size={15} />Share</button>
			<PersonMenu person={author} kind="list" id={list.id} what="this list" />
		</div>
	</header>
	{#if list.books.length}
		<ol>
			{#each list.books as book, i (book.bookId)}
				<li>
					{#if list.ranked}<span class="n">{i + 1}</span>{/if}
					<a class="cover" href={bookHref(book.bookId)} tabindex="-1" aria-hidden="true"><Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} /></a>
					<div>
						<h2><a href={bookHref(book.bookId)}>{book.title}</a></h2>
						{#if book.bookAuthor}<p>{book.bookAuthor}</p>{/if}
						{#if book.note}<p class="note">{book.note}</p>{/if}
					</div>
					<span class="end">
						{#if diary.of(book.bookId)}<small>{#if diary.of(book.bookId)?.endDate}<Check size={13} strokeWidth={2.25} />Read{:else}<BookOpen size={13} />Reading{/if}</small>
						{:else}<ShelfButton icon book={{ bookId: book.bookId, title: book.title, bookAuthor: book.bookAuthor, coverI: coverIndex(book.coverUrl), firstPublishYear: null }} />{/if}
					</span>
				</li>
			{/each}
		</ol>
	{:else}<Empty title="Nothing on it yet" />{/if}
</div>

<style>
	.page {
		max-width: 44rem;
		padding-block: 1rem;
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.5rem;
		font-size: 0.9375rem;
		font-weight: 520;
	}
	h1 {
		font-size: clamp(2.25rem, 1.6rem + 2.8vw, 3.5rem);
		font-weight: 380;
		line-height: 1.03;
		letter-spacing: -0.03em;
	}
	.about {
		margin-top: 0.5rem;
		font: 400 1.125rem/1.48 var(--text);
		color: var(--muted);
		white-space: pre-line;
	}
	.foot {
		position: relative;
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-block: 0.875rem 0.25rem;
		padding-bottom: 0.75rem;
		border-bottom: 1px solid;
		border-image: var(--hair);
	}
	@media (max-width: 599px) {
		.foot p {
			flex-basis: 100%;
		}
	}
	/* How far through the list the reader is, along the rule under it. */
	.through {
		position: absolute;
		inset: auto 0 -2px;
		height: 3px;
	}
	.through i {
		display: block;
		width: calc(var(--far) * 100%);
		height: 100%;
		--from: var(--apricot);
		--to: var(--butter);
		animation: far 1.1s var(--ease) 0.2s backwards;
	}
	.through.all i {
		--from: var(--ok);
		--to: color-mix(in oklab, var(--ok), var(--bg) 45%);
	}
	@keyframes far {
		from { width: 0; }
	}
	.foot p {
		margin-right: auto;
		font-size: 0.875rem;
		color: var(--hint);
	}
	li {
		position: relative;
		display: flex;
		align-items: center;
		gap: 1rem;
		padding-block: 0.625rem;
		border-bottom: 1px solid;
		border-image: var(--hair);
	}
	li > div {
		flex: 1;
		min-width: 0;
	}
	.n {
		width: 1.75rem;
		font: 360 1.75rem/1 var(--title);
		font-variant-numeric: lining-nums;
		text-align: right;
		color: var(--hint);
	}
	.cover {
		flex: none;
		width: 3.25rem;
	}
	h2 {
		font-size: 1.25rem;
	}
	h2 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	li:hover h2 {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}
	li p {
		font-size: 0.875rem;
		color: var(--hint);
	}
	li .note {
		margin-top: 0.375rem;
		font: 400 1rem/1.5 var(--text);
		color: var(--muted);
	}
	.end {
		position: relative;
		z-index: 1;
	}
	small {
		display: flex;
		align-items: center;
		gap: 0.3125rem;
		font-size: 0.8125rem;
		color: var(--ok);
	}
	@media (min-width: 900px) {
		.page {
			padding-top: 2.25rem;
		}
		.cover {
			width: 4.5rem;
		}
	}
</style>
