<script lang="ts">
	import { dress, girth } from '$lib/spine';
	import { countPages, pagesOf } from '$lib/stores/pages.svelte';
	import Spine from './Spine.svelte';

	/** A year's goal as a shelf: what has been finished stands on it, and there is a gap for each that is still to come. */
	let { books, goal }: { books: { title: string; bookId?: string; bookAuthor?: string | null; pageCount?: number | null; coverUrl: string | null }[]; goal: number } = $props();
	/** More than this many are too thin to be told apart. */
	const MOST = 60;
	const stand = $derived(books.slice(-MOST));
	$effect(() => void countPages(stand));
	const gaps = $derived(Math.max(0, goal - books.length));
	const narrow = $derived(stand.length + gaps > MOST);
</script>

<div class={['shelf', { met: books.length >= goal }]} role="progressbar" aria-label="Reading goal" aria-valuemin="0" aria-valuemax={goal} aria-valuenow={Math.min(books.length, goal)} aria-valuetext="{books.length} of {goal} books">
	{#each stand as book, i (i)}
		<span class="book" title={book.title} style:height="{dress(book.title).tall * 100}%" style:--thick={girth(pagesOf(book)) * 10} style:--i={i / stand.length}><Spine title={book.title} author={book.bookAuthor} src={book.coverUrl} plain={stand.length + gaps > 26} /></span>
	{/each}
	{#if narrow && gaps}<i style:flex-grow={gaps}></i>{:else}{#each { length: gaps }, i (i)}<i></i>{/each}{/if}
</div>

<style>
	.shelf {
		position: relative;
		display: flex;
		align-items: flex-end;
		gap: 1.5px;
		height: 5.5rem;
		margin-bottom: 5px;
	}
	.shelf::after {
		content: '';
		position: absolute;
		inset: 100% 0 auto;
		height: 5px;
		border-radius: 1px 1px 3px 3px;
		background: var(--raised);
	}
	.book,
	i {
		flex: 1 1 0;
		min-width: 0;
		max-width: 2.75rem;
	}
	i {
		height: 84%;
		max-width: none;
		border-radius: 2px;
		background: linear-gradient(transparent, color-mix(in srgb, var(--ink) 9%, transparent));
	}
	/* As thick as it is long, beside the others. */
	.book {
		flex-grow: var(--thick);
		max-width: calc(var(--thick) * 0.7rem);
		transform-origin: 50% 100%;
		transition: translate 0.45s var(--spring);
		animation: stand 0.6s calc(var(--i) * 700ms) var(--ease) backwards;
	}
	@media (hover: hover) {
		.book:hover {
			translate: 0 -8%;
		}
	}
	/* A goal that is met shines from end to end. */
	@media (prefers-reduced-motion: no-preference) {
		.met::before {
			content: '';
			position: absolute;
			inset: 0;
			z-index: 1;
			background: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.6), transparent 70%) 0 0 / 45% 100% no-repeat;
			mix-blend-mode: soft-light;
			pointer-events: none;
			animation: shine 5s 1.4s ease-in-out infinite backwards;
		}
	}
	@keyframes stand {
		from { opacity: 0; transform: translateY(-40%) rotate(5deg); }
	}
	@keyframes shine {
		from { background-position: -90% 0; }
		45%, to { background-position: 190% 0; }
	}
</style>
