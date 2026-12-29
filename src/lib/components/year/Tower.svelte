<script lang="ts">
	import type { YearBook } from '$lib/api/schema';
	import { dress } from '$lib/spine';
	import { countPages, pagesOf as counted } from '$lib/stores/pages.svelte';
	import { cloth } from '$lib/slides';
	import { legible } from '$lib/poster';
	import { height, thickness } from '$lib/year';
	import Spine from '../Spine.svelte';

	/** The year's books lying on one another, as thick as they are, beside a tape. The pile gives a little, as piles do. */
	let { books, pages, ink }: { books: YearBook[]; pages: number; ink: string } = $props();
	const pile = $derived(books.slice(0, 36).toReversed());
	$effect(() => void countPages(books));
	const pagesOf = (book: YearBook) => counted(book) ?? 250;
	const all = $derived(pile.reduce((sum, book) => sum + pagesOf(book), 0));
	const tall = $derived(thickness(pages));
	/** A mark on the ruler every so many centimetres. */
	const step = $derived([1, 2, 5, 10, 20, 25, 50, 100, 200].find((s) => tall / s <= 9) ?? 500);
	const marks = $derived(Array.from({ length: Math.floor(tall / step) + 1 }, (_, i) => i * step));
</script>

<div class="both" style:--n={pile.length}>
	<div class="pile">
		{#each pile as book, i (`${book.bookId} ${i}`)}
			{const { tall: long, luck } = $derived(dress(book.title))}
			<div class="book" data-book={book.bookId} data-lying style:--share={pagesOf(book) / all} style:--i={i} style:--up={i / pile.length} style:width="{(62 + (long - 0.8) * 150).toFixed(1)}%" style:left="{((luck - 0.5) * 7).toFixed(1)}%"><Spine title={book.title} author={book.bookAuthor} src={book.coverUrl} lying /></div>
		{/each}
	</div>
	<div class="ruler" style:--cloth={cloth(ink)} style:color={legible(cloth(ink))}>
		{#each marks as mark (mark)}<span style:bottom="{(mark / tall) * 100}%">{mark}</span>{/each}
		<em>{height(pages).cm}</em>
	</div>
</div>

<style>
	.both {
		/* A few books do not become as thick as doors. */
		--tall: min(100cqh - 1.75rem, calc(var(--n) * 3.5rem));
		position: absolute;
		inset: auto 0 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 3.25rem;
		align-items: end;
		gap: 0.75rem;
		max-width: 36rem;
		margin-inline: auto;
	}
	.pile {
		display: flex;
		flex-direction: column-reverse;
		align-items: center;
		height: var(--tall);
	}
	.book {
		position: relative;
		flex: none;
		height: calc(var(--tall) * var(--share) - 1.5px);
		margin-top: 1.5px;
		animation: land 0.62s calc(0.3s + var(--i) * 1.6s / var(--n)) cubic-bezier(0.3, 0, 0.3, 1.12) backwards, give 7s calc(var(--up) * -0.6s) ease-in-out infinite alternate;
	}
	.ruler {
		position: relative;
		height: var(--tall);
		width: 2.625rem;
		border-radius: 2px 2px 0 0;
		background: repeating-linear-gradient(transparent 0 calc(1.2cqh - 1px), rgb(0 0 0 / 0.28) 0 1.2cqh) 0 0 / 0.375rem 100% no-repeat, linear-gradient(90deg, rgb(255 255 255 / 0.16), transparent 30%, rgb(0 0 0 / 0.14)), var(--weave) 0 0 / 4.5rem, var(--cloth);
		font: 580 0.75rem/1 var(--ui);
		font-variant-numeric: tabular-nums;
		animation: measure 1.9s 0.3s cubic-bezier(0.3, 0, 0.5, 1) backwards;
	}
	.ruler span {
		position: absolute;
		left: 0;
		display: flex;
		align-items: center;
		gap: 0.375rem;
		translate: 0 50%;
	}
	/* The lowest stands on the ground with the books. */
	.ruler span:first-child {
		translate: none;
		align-items: flex-end;
		padding-bottom: 2px;
	}
	.ruler span::before {
		content: '';
		width: 0.75rem;
		height: 1.5px;
		background: currentColor;
	}
	em {
		position: absolute;
		bottom: calc(100% + 0.625rem);
		right: 0;
		font: 560 1.0625rem/1 var(--ui);
		color: var(--ink);
		white-space: nowrap;
		animation: fade-in 0.4s 2s backwards;
	}
	@keyframes land {
		from {
			opacity: 0;
			transform: translateY(-34cqh) rotate(-3deg);
		}
	}
	@keyframes give {
		from {
			translate: calc(var(--up) * var(--up) * -1.6cqw);
		}
		to {
			translate: calc(var(--up) * var(--up) * 1.6cqw);
		}
	}
	@keyframes measure {
		from {
			clip-path: inset(100% -4rem 0 0);
		}
		to {
			clip-path: inset(-3rem -4rem 0 0);
		}
	}
</style>
