<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import type { YearBook } from '$lib/api/schema';
	import { seal } from '$lib/slides';
	import Cover from '../Cover.svelte';
	import Stars from '../Stars.svelte';
	import Drawn from './Drawn.svelte';

	/** The one they liked best, and up to four that came close. */
	let { books, ink }: { books: YearBook[]; ink: string } = $props();
	const [first, ...rest] = $derived(books.slice(0, 5));
</script>

<div class="best">
	<figure class="first">
		<div class="book" data-book={first.bookId}><Cover src={resizeCover(first.coverUrl, 'L')} title={first.title} author={first.bookAuthor} eager />{#if first.rating}<span class="seal"><Drawn thing={seal(String(first.rating), ink, 'stars')} /></span>{/if}</div>
		<figcaption><b>{first.title}</b>{#if first.bookAuthor}<span>{first.bookAuthor}</span>{/if}{#if first.rating}<Stars value={first.rating} size={18} />{/if}</figcaption>
	</figure>
	{#if rest.length}
		<div class="rest">
			{#each rest as { bookId, title, bookAuthor, coverUrl, rating }, i (`${bookId} ${i}`)}
				<div style:--i={i} data-book={bookId}><Cover src={resizeCover(coverUrl, 'M')} {title} author={bookAuthor} eager />{#if rating}<Stars value={rating} size={11} quiet />{/if}</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.best {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		gap: 3.5cqh;
	}
	.first {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: end;
		gap: 1.25rem;
	}
	.book {
		width: min(52cqw, 39cqh);
		animation: up 0.9s 0.25s var(--ease) backwards, hover 4.6s ease-in-out infinite alternate;
	}
	.book {
		position: relative;
	}
	.seal {
		position: absolute;
		right: -13%;
		bottom: -5%;
		width: 36%;
		animation: stuck 0.45s 1.3s var(--ease) backwards;
	}
	@keyframes stuck {
		from {
			opacity: 0;
			scale: 1.5;
		}
	}
	figcaption {
		display: grid;
		gap: 0.375rem;
		animation: fade-in 0.6s 0.7s backwards;
	}
	figcaption b {
		font: 440 clamp(1.25rem, 6.4cqw, 2rem) / 1.08 var(--title);
		letter-spacing: -0.02em;
		overflow-wrap: break-word;
		text-wrap: balance;
	}
	figcaption span:not(:global(.stars)) {
		font: 1.0625rem/1.25 var(--text);
		color: var(--muted);
	}
	@container (max-aspect-ratio: 1) {
		.first {
			grid-template: auto auto / minmax(0, 1fr);
			align-content: center;
			justify-items: center;
			gap: 1rem;
		}
		.book {
			/* What is left by the others below it, and by its own name and stars. */
			width: min(66cqw, (96.5cqh - min(37cqw, 31cqh) - 7.25rem) / 1.5);
		}
		figcaption {
			justify-items: center;
			text-align: center;
		}
	}
	.rest {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.875rem;
		width: min(100%, 84cqh);
	}
	.rest > div {
		display: grid;
		justify-items: start;
		gap: 0.5rem;
		animation: up 0.8s calc(0.6s + var(--i) * 90ms) var(--ease) backwards, hover 4s calc(var(--i) * -0.9s) ease-in-out infinite alternate;
	}
	.rest :global(.cover) {
		width: 100%;
	}
	@keyframes hover {
		from {
			translate: 0 -0.25rem;
		}
		to {
			translate: 0 0.25rem;
		}
	}
	@keyframes up {
		from {
			opacity: 0;
			transform: translateY(10cqh);
		}
	}
</style>
