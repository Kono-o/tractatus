<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import type { Year } from '$lib/api/schema';
	import { recordsOf } from '$lib/year';
	import Cover from '../Cover.svelte';

	/** The first book of the year, the last, the longest and so on, each with what it was. */
	let { y }: { y: Year } = $props();
	const marks = $derived(recordsOf(y));
</script>

<ul style:--many={marks.length}>
	{#each marks as { kind, more, book }, i (kind)}
		<li style:--i={i}>
			<div class="book"><Cover src={resizeCover(book.coverUrl, 'L')} title={book.title} author={book.bookAuthor} eager /></div>
			<div class="words"><small>{kind}, {more}</small><b>{book.title}</b>{#if book.bookAuthor}<span>{book.bookAuthor}</span>{/if}</div>
		</li>
	{/each}
</ul>

<style>
	ul {
		--gap: min(1.25rem, 3cqh);
		--high: min(11.5rem, calc((100cqh - (var(--many) - 1) * var(--gap)) / var(--many)));
		position: absolute;
		inset: 0;
		display: grid;
		align-content: center;
		gap: var(--gap);
	}
	li {
		display: flex;
		align-items: center;
		gap: 1.125rem;
	}
	.book {
		flex: none;
		width: calc(var(--high) / 1.5);
		animation: stand 0.9s calc(0.25s + var(--i) * 0.35s) var(--ease) backwards;
	}
	.words {
		display: grid;
		gap: 0.25rem;
		min-width: 0;
		animation: fade-in 0.6s calc(0.6s + var(--i) * 0.35s) backwards;
	}
	small {
		font: 520 0.875rem/1.2 var(--ui);
		color: var(--muted);
	}
	b {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		font: 440 1.5rem/1.08 var(--title);
		letter-spacing: -0.025em;
		text-wrap: balance;
	}
	span {
		font: 1rem/1.25 var(--text);
		color: var(--muted);
	}
	@media (min-width: 860px) {
		small {
			font-size: 1rem;
		}
		b {
			font-size: 2rem;
		}
		span {
			font-size: 1.125rem;
		}
	}
	@keyframes stand {
		from {
			opacity: 0;
			transform: translateX(-2.5rem) rotate(-9deg);
		}
	}
</style>
