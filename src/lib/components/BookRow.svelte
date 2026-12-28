<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Plus from '@lucide/svelte/icons/plus';
	import { auth } from '$lib/api/auth.svelte';
	import { coverUrl, type BookSummary } from '$lib/api/books';
	import { asBook } from '$lib/book-lookup.svelte';
	import { authorHref, bookHref } from '$lib/links';
	import { focus } from '$lib/motion';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import Cover from './Cover.svelte';
	import ShelfButton from './ShelfButton.svelte';
	import Stars from './Stars.svelte';

	/** A book from the catalogue, with what you already made of it. */
	let { book, showAuthor = true, i = 0 }: { book: BookSummary; showAuthor?: boolean; /** Which one of those that arrive together. */ i?: number } = $props();
	const mine = $derived(diary.of(book.olid));

	function log() {
		if (dialogs.requireSignIn(auth.signedIn, 'Sign in to log this book in your diary.')) dialogs.editLog(asBook(book), mine);
	}
</script>

<li in:focus={{ duration: 420, delay: Math.min(i, 10) * 40 }}>
	<a class="cover" href={bookHref(book.olid)} tabindex="-1" aria-hidden="true"><Cover src={coverUrl(book.coverI, 'M')} title={book.title} /></a>
	<div>
		<h2><a href={bookHref(book.olid)}>{book.title}</a></h2>
		<p>
			{#if showAuthor && book.author}{#if book.authorId}<a class="author" href={authorHref(book.authorId)}>{book.author}</a>{:else}{book.author}{/if}{#if book.year}{', '}{/if}{/if}{book.year ?? ''}
		</p>
		{#if mine}<p class="mine">{#if mine.rating}<Stars value={mine.rating} size={12} />{:else}{mine.endDate ? 'You read this' : 'You are reading this'}{/if}</p>{/if}
	</div>
	<div class="actions">
		<button type="button" class={['iconbtn', { done: mine }]} aria-label="{mine ? 'Edit your log of' : 'Log'} {book.title}" title={mine ? 'In your diary' : 'Log this book'} onclick={log}>
			{#if mine}<Check size={18} />{:else}<Plus size={18} />{/if}
		</button>
		{#if !mine}<ShelfButton icon book={{ bookId: book.olid, title: book.title, bookAuthor: book.author, coverI: book.coverI, firstPublishYear: book.year }} />{/if}
	</div>
</li>

<style>
	li {
		position: relative;
		display: grid;
		grid-template-columns: 3.5rem minmax(0, 1fr) auto;
		gap: 0.875rem;
		align-items: center;
		padding-block: 0.625rem;
		border-bottom: 1px solid;
		border-image: var(--hair);
	}
	h2 {
		font-size: 1.1875rem;
	}
	h2 a {
		background: linear-gradient(currentColor, currentColor) 0 100% / 0 1px no-repeat;
		transition: background-size 0.45s var(--ease);
	}
	li:hover h2 a {
		background-size: 100% 1px;
	}
	h2 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	p {
		margin-top: 0.0625rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.author {
		position: relative;
		z-index: 1;
	}
	.author:hover {
		color: var(--ink);
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.mine {
		margin-top: 0.3125rem;
		font-size: 0.8125rem;
	}
	.done,
	.done:hover:not(:disabled) {
		color: var(--ok);
	}
	.actions {
		position: relative;
		z-index: 1;
		display: flex;
	}
	.actions button:hover :global(svg) {
		scale: 1.15;
	}
	.actions :global(svg) {
		transition: scale 0.35s var(--spring);
	}
	@media (min-width: 900px) {
		li {
			grid-template-columns: 4rem minmax(0, 1fr) auto;
		}
	}
</style>
