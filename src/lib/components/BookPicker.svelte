<script lang="ts">
	import { coverUrl } from '$lib/api/books';
	import type { Favorite } from '$lib/api/schema';
	import { arrows } from '$lib/arrows';
	import { asBook, bookLookup } from '$lib/book-lookup.svelte';
	import { diary } from '$lib/stores/diary.svelte';
	import { focus } from '$lib/motion';
	import BookLine from './BookLine.svelte';
	import Finding from './Finding.svelte';
	import Note from './Note.svelte';
	import SearchField from './SearchField.svelte';
	import Stars from './Stars.svelte';

	/** Find one book. Before anything is typed it offers `suggested`: your shelf, say. */
	let {
		onpick,
		suggested = [],
		suggestedLabel = '',
		taken = []
	}: { onpick: (book: Favorite) => void; suggested?: Favorite[]; suggestedLabel?: string; taken?: string[] } = $props();

	const lookup = bookLookup(20);
	const typing = $derived(lookup.query.trim().length > 1);
</script>

<div {@attach arrows} data-busy={lookup.busy}>
	<SearchField small bind:value={lookup.query} label="Title or author" placeholder="Title, author or ISBN" busy={lookup.busy} data-autofocus onscan={(isbn) => (lookup.query = isbn)} />
	<div class="results" aria-live="polite">
		{#if !typing}
			{#if suggested.length}
				<p class="label">{suggestedLabel}</p>
				<ul>
					{#each suggested as book (book.bookId)}
						<li><button type="button" data-item disabled={taken.includes(book.bookId)} onclick={() => onpick(book)}><BookLine title={book.title} note={book.bookAuthor} cover={book.coverUrl} /></button></li>
					{/each}
				</ul>
			{/if}
		{:else if lookup.error}
			<Note of={lookup.error} />
		{:else if lookup.none}
			<Note tone="info" of="Nothing found. Try only the title, or only the author." />
		{:else}
			{#if lookup.busy}<Finding began={lookup.began} rows={lookup.items.length ? 0 : 6} />{/if}
			{#if lookup.near && lookup.items.length}<p class="label">Nothing matches exactly. The nearest:</p>{/if}
			<ul class={{ stale: lookup.busy }}>
				{#each lookup.items as book, i (book.olid)}
					{const mine = $derived(diary.of(book.olid))}
					<li in:focus={{ duration: 420, delay: Math.min(i, 8) * 40 }}>
						<button type="button" data-item disabled={taken.includes(book.olid)} onclick={() => onpick(asBook(book))}>
							<BookLine title={book.title} note={[book.author, book.year].filter(Boolean).join(', ')} cover={coverUrl(book.coverI, 'S')}>
								{#snippet end()}
									{#if taken.includes(book.olid)}<small>Added</small>
									{:else if mine?.rating}<Stars value={mine.rating} size={11} />
									{:else if mine}<small>{mine.endDate ? 'Read' : 'Reading'}</small>{/if}
								{/snippet}
							</BookLine>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>

<style>
	.results {
		min-height: min(22rem, 50dvh);
		margin-top: 0.75rem;
	}
	.results button {
		width: calc(100% + 1.25rem);
		margin-inline: -0.625rem;
		padding: 0.5rem 0.625rem;
		border-radius: var(--radius);
		transition: background-color 0.15s;
	}
	.results button:disabled {
		opacity: 0.5;
	}
	.results button:is(:hover, :focus-visible):not(:disabled) {
		outline: none;
		background: var(--surf);
	}
	.label {
		padding: 0.5rem 0 0.25rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	small {
		font-size: 0.75rem;
		color: var(--hint);
	}
	.stale {
		opacity: 0.55;
		transition: opacity 0.2s 0.15s;
	}
</style>
