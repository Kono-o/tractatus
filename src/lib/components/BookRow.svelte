<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Plus from '@lucide/svelte/icons/plus';
	import { auth } from '$lib/api/auth.svelte';
	import { coverUrl, type BookSummary } from '$lib/api/books';
	import { asBook } from '$lib/book-lookup.svelte';
	import { authorHref, bookHref } from '$lib/links';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import Cover from './Cover.svelte';
	import ShelfButton from './ShelfButton.svelte';
	import Stars from './Stars.svelte';

	/** A book from the catalogue, with what you already made of it. */
	let { book, showAuthor = true }: { book: BookSummary; showAuthor?: boolean } = $props();
	const mine = $derived(diary.of(book.olid));

	function log() {
		if (dialogs.requireSignIn(auth.signedIn, 'Sign in to log this book in your diary.')) dialogs.editLog(asBook(book), mine);
	}
</script>

<li>
	<a class="cover" href={bookHref(book.olid)} tabindex="-1" aria-hidden="true"><Cover src={coverUrl(book.coverI, 'M')} title={book.title} /></a>
	<div>
		<h2><a href={bookHref(book.olid)}>{book.title}</a></h2>
		<p>
			{#if showAuthor && book.author}{#if book.authorId}<a class="author" href={authorHref(book.authorId)}>{book.author}</a>{:else}{book.author}{/if}{/if}
			{#if showAuthor && book.author && book.year}·{/if}
			{book.year ?? ''}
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
		grid-template-columns: 3rem minmax(0, 1fr) auto;
		gap: 1rem;
		align-items: center;
		padding-block: 0.875rem;
		border-bottom: 1px solid var(--rule);
	}
	h2 {
		font-size: 1.0625rem;
		line-height: 1.3;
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
		text-decoration-color: var(--hint);
	}
	p {
		margin-top: 0.125rem;
		font-size: 0.8125rem;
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
		margin-top: 0.25rem;
		font-size: 0.75rem;
	}
	.done {
		color: var(--ok);
	}
	.actions {
		position: relative;
		z-index: 1;
		display: flex;
	}
	@media (min-width: 900px) {
		li {
			grid-template-columns: 4rem minmax(0, 1fr) auto;
		}
	}
</style>
