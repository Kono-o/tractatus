<script lang="ts">
	import type { YearBook } from '$lib/api/schema';
	import { cloth } from '$lib/cloth';
	import { height, thickness } from '$lib/year';

	/** The year's books lying on one another, as thick as they are, beside a ruler. */
	let { books, pages }: { books: YearBook[]; pages: number } = $props();
	const pile = $derived(books.slice(0, 40).toReversed());
	const pagesOf = (book: YearBook) => book.pageCount ?? 250;
	const all = $derived(pile.reduce((sum, book) => sum + pagesOf(book), 0));
	const tall = $derived(thickness(pages));
	/** A mark on the ruler every so many centimetres. */
	const step = $derived([1, 2, 5, 10, 20, 25, 50, 100, 200].find((s) => tall / s <= 9) ?? 500);
	const marks = $derived(Array.from({ length: Math.floor(tall / step) + 1 }, (_, i) => i * step));
	const wide = (title: string) => 80 + ((title.length * 37) % 20);
</script>

<div class="both" style:--n={pile.length}>
	<div class="pile">
		{#each pile as book, i (`${book.bookId} ${i}`)}
			{const { paper, ink } = $derived(cloth(book.title))}
			<i style:--share={pagesOf(book) / all} style:--i={i} style:width="{wide(book.title)}%" style:background={paper} style:color={ink}><b>{book.title}</b></i>
		{/each}
	</div>
	<div class="ruler">
		{#each marks as mark (mark)}<span style:bottom="{(mark / tall) * 100}%">{mark}</span>{/each}
		<em>{height(pages).cm}</em>
	</div>
</div>

<style>
	.both {
		/* A few books do not become as thick as doors. */
		--tall: min(86cqh, calc(var(--n) * 3.5rem));
		position: absolute;
		inset: auto 0 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 3.5rem;
		align-items: end;
		gap: 1rem;
		max-width: 34rem;
		margin-inline: auto;
	}
	.pile {
		display: flex;
		flex-direction: column-reverse;
		align-items: center;
		height: var(--tall);
	}
	i {
		container-type: size;
		display: grid;
		align-items: center;
		flex: none;
		height: calc(var(--tall) * var(--share) - 1.5px);
		margin-top: 1.5px;
		border-radius: 3px;
		overflow: hidden;
		animation: land 0.6s calc(0.3s + var(--i) * 1.6s / var(--n)) cubic-bezier(0.3, 0, 0.3, 1.12) backwards;
	}
	i:nth-child(3n) {
		translate: 2.5% 0;
	}
	i:nth-child(3n + 1) {
		translate: -2% 0;
	}
	b {
		overflow: hidden;
		padding-inline: 0.875rem;
		font: 480 clamp(0px, 58cqh, 1.0625rem) / 1.2 var(--title);
		font-style: normal;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	@container (max-height: 11px) {
		b {
			visibility: hidden;
		}
	}
	.ruler {
		position: relative;
		height: var(--tall);
		border-left: 1.5px solid var(--hint);
		font: 500 0.8125rem/1 var(--ui);
		color: var(--hint);
		font-variant-numeric: tabular-nums;
		animation: grow 1.9s 0.3s cubic-bezier(0.3, 0, 0.5, 1) backwards;
	}
	.ruler span {
		position: absolute;
		left: 0;
		display: flex;
		align-items: center;
		gap: 0.375rem;
		translate: 0 50%;
	}
	.ruler span::before {
		content: '';
		width: 0.5rem;
		height: 1.5px;
		background: currentColor;
	}
	em {
		position: absolute;
		bottom: calc(100% + 0.5rem);
		left: 0;
		font: 560 1rem/1 var(--ui);
		color: var(--ink);
		white-space: nowrap;
		animation: fade-in 0.4s 2s backwards;
	}
	@keyframes land {
		from {
			opacity: 0;
			transform: translateY(-34cqh);
		}
	}
	@keyframes grow {
		from {
			clip-path: inset(100% 0 0 0);
		}
		to {
			clip-path: inset(-3rem 0 0 0);
		}
	}
</style>
