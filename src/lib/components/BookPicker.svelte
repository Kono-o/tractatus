<script lang="ts">
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Search from '@lucide/svelte/icons/search';
	import { coverUrl } from '$lib/api/books';
	import type { Favorite } from '$lib/api/schema';
	import { arrows } from '$lib/arrows';
	import { asBook, bookLookup } from '$lib/book-lookup.svelte';
	import { diary } from '$lib/stores/diary.svelte';
	import BookLine from './BookLine.svelte';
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
	<div class="box">
		<Search size={16} />
		<input class="input" type="search" placeholder="Title, author or ISBN" aria-label="Title or author" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" data-autofocus bind:value={lookup.query} />
		{#if lookup.busy}<LoaderCircle class="spin" size={16} />{/if}
	</div>
	<div class="results" aria-live="polite">
		{#if !typing}
			{#if suggested.length}
				<p class="label">{suggestedLabel}</p>
				<ul>
					{#each suggested as book (book.bookId)}
						<li><button type="button" data-item onclick={() => onpick(book)}><BookLine title={book.title} note={book.bookAuthor} cover={book.coverUrl} /></button></li>
					{/each}
				</ul>
			{/if}
		{:else if lookup.error}
			<p class="help" role="alert">{lookup.error}</p>
		{:else if lookup.none}
			<p class="help">Nothing found. Try only the title, or only the author.</p>
		{:else}
			{#if lookup.near && lookup.items.length}<p class="label">Nothing matches exactly. The nearest:</p>{/if}
			<ul class={{ stale: lookup.busy }}>
				{#each lookup.items as book (book.olid)}
					{const mine = $derived(diary.of(book.olid))}
					<li>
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
	.box {
		position: relative;
		color: var(--hint);
	}
	.box > :global(svg) {
		position: absolute;
		z-index: 1;
		top: calc(50% - 8px);
		left: 1rem;
		pointer-events: none;
	}
	.box > :global(.spin) {
		left: auto;
		right: 1rem;
	}
	input {
		padding-inline: 2.625rem;
		border-radius: 99px;
		color: var(--ink);
	}
	input::-webkit-search-cancel-button {
		display: none;
	}
	.results {
		min-height: min(22rem, 50dvh);
		margin-top: 0.75rem;
	}
	button {
		width: calc(100% + 1.25rem);
		margin-inline: -0.625rem;
		padding: 0.5rem 0.625rem;
		border-radius: var(--radius);
		transition: background-color 0.15s;
	}
	button:disabled {
		opacity: 0.5;
	}
	button:is(:hover, :focus-visible):not(:disabled) {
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
