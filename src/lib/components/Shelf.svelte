<script lang="ts" generics="T extends { title: string; bookId?: string; coverUrl?: string | null; bookAuthor?: string | null; pageCount?: number | null }">
	import type { Attachment } from 'svelte/attachments';
	import { prefersReducedMotion } from 'svelte/motion';
	import { resizeCover } from '$lib/api/books';
	import { shelve } from '$lib/shelf';
	import { counted, countPages, pagesOf } from '$lib/stores/pages.svelte';
	import Cover from './Cover.svelte';
	import Spine from './Spine.svelte';

	/**
	 * Books on shelves, as thick as they are long, over as many shelves as they need. Some may show their
	 * front. Every now and then one is pulled out a little and put back.
	 */
	let { books, faced, most = 176, high, gap = 20, rows, centred = false, href, onpick, lasts = 1500, delay = 250, lively = true, board = true }: {
		books: readonly T[]; faced?: (book: T, i: number) => boolean;
		/** The tallest a shelf may be, and what is between two. */
		most?: number; gap?: number;
		/** They are this tall, and it grows with what is on it. */
		high?: number; rows?: number; centred?: boolean;
		href?: (book: T) => string; onpick?: (book: T) => void;
		/** How long it takes for all of them to be put there. */
		lasts?: number; delay?: number; lively?: boolean; board?: boolean;
	} = $props();

	let size = $state.raw({ w: 0, h: 0 });
	const measured: Attachment<HTMLElement> = (frame) => {
		const watch = new ResizeObserver(([{ contentRect: { width, height } }]) => {
			if (Math.abs(width - size.w) > 0.5 || (!high && Math.abs(height - size.h) > 0.5)) size = { w: width, h: height };
		});
		watch.observe(frame);
		return () => watch.disconnect();
	};
	/** They are put up once it is known how thick each is, or when that takes too long. Then they get their thickness later, where they stand. */
	const PATIENCE = 1600;
	let waited = $state.raw<readonly T[] | null>(null);
	let late = $state(false);
	const ready = $derived(waited === books || counted(books));
	$effect(() => {
		const some = books;
		if (counted(some)) return;
		late = false;
		const timer = setTimeout(() => (waited = some), PATIENCE);
		void countPages(some).then(() => {
			if (books !== some) return;
			late = waited === some;
			waited = some;
		});
		return () => clearTimeout(timer);
	});
	const thick = $derived(ready ? books.map((book) => ({ book, title: book.title, pageCount: pagesOf(book) })) : []);
	const set = $derived(size.w && (high || size.h) && thick.length ? shelve(thick, size.w, size.h, { most, gap, faced: faced && (({ book }, i) => faced(book, i)), rows, centred, high }) : null);
	const before = $derived.by(() => {
		let sum = 0;
		return set?.rows.map((row) => (sum += row.length) - row.length) ?? [];
	});

	/** The one that is out just now. */
	let out = $state(-1);
	let seen = $state(false);
	const watched: Attachment<HTMLElement> = (frame) => {
		const watch = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting));
		watch.observe(frame);
		return () => watch.disconnect();
	};
	$effect(() => {
		if (!lively || !seen || prefersReducedMotion.current || books.length < 2) return;
		let turn = 0;
		const next = () => {
			// Never the same one, nor a neighbour, twice.
			out = out < 0 ? Math.floor(((turn++ * 0.618 + 0.31) % 1) * books.length) : -1;
			timer = setTimeout(next, out < 0 ? 900 : 1500);
		};
		let timer = setTimeout(next, delay + lasts + 900);
		return () => (clearTimeout(timer), (out = -1));
	});
</script>

<div class={['shelves', { grows: high }]} {@attach measured} {@attach watched} style:--gap="{gap}px" style:min-height={high ? `${high + 6}px` : undefined} style:--step="{late ? 0 : Math.min(90, lasts / Math.max(1, books.length)).toFixed(1)}ms" style:--delay="{late ? 0 : delay}ms">
	{#if set}
		{#each set.rows as places, r (r)}
			<div class={['row', { board }]} style:height="{set.high}px">
				{#each places as { book: { book }, x, w, h, faced, lean }, i (`${book.bookId ?? book.title} ${i}`)}
					{const n = $derived(before[r] + i)}
					{const said = $derived(href || onpick ? book.title : undefined)}
					<svelte:element this={href ? 'a' : onpick ? 'button' : 'span'} href={href?.(book)} type={onpick && 'button'} role={onpick && 'button'} onclick={onpick && (() => onpick(book))} aria-label={said} title={said} class={['book', { faced, out: n === out }]} data-book={book.bookId} style:left="{x.toFixed(1)}px" style:width="{w.toFixed(1)}px" style:height="{h.toFixed(1)}px" style:--i={n} style:--lean="{lean.toFixed(1)}deg">
						{#if faced}<Cover src={resizeCover(book.coverUrl ?? null, 'M')} title={book.title} author={book.bookAuthor} eager />{:else}<Spine title={book.title} author={book.bookAuthor} src={book.coverUrl} />{/if}
					</svelte:element>
				{/each}
			</div>
		{/each}
	{/if}
</div>

<style>
	.shelves {
		display: grid;
		align-content: center;
		gap: var(--gap);
		width: 100%;
		height: 100%;
	}
	.grows {
		height: auto;
		padding-bottom: 5px;
	}
	.row {
		position: relative;
	}
	.board::after {
		content: '';
		position: absolute;
		inset: 100% -0.375rem auto;
		height: 5px;
		border-radius: 1px 1px 3px 3px;
		background: var(--board, var(--raised));
	}
	.book {
		position: absolute;
		bottom: 0;
		rotate: var(--lean);
		transform-origin: 0 100%;
		transition: translate 0.55s var(--spring);
		animation: put 0.62s calc(var(--delay) + var(--i) * var(--step)) var(--ease) backwards;
	}
	.out {
		translate: 0 -8%;
	}
	@media (hover: hover) {
		:is(a, button).book:hover {
			translate: 0 -8%;
		}
	}
	:is(a, button).book:focus-visible {
		translate: 0 -8%;
	}
	@keyframes put {
		from {
			opacity: 0;
			transform: translateY(-46%) rotate(4deg);
		}
	}
</style>
