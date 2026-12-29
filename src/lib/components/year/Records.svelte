<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import type { Year } from '$lib/api/schema';
	import { label } from '$lib/slides';
	import { spread } from '$lib/sum';
	import { recordsOf } from '$lib/year';
	import Cover from '../Cover.svelte';
	import Spine from '../Spine.svelte';
	import Drawn from './Drawn.svelte';

	/** The first book of the year, the last, the longest and so on, each with what it was. They are taken off the shelf one after the other and turned to the front. */
	let { y, inks }: { y: Year; inks: readonly string[] } = $props();
	const marks = $derived(recordsOf(y));
	const tints = $derived(spread(inks, Math.max(2, marks.length)));
</script>

<ul style:--many={marks.length}>
	{#each marks as { kind, more, book }, i (kind)}
		<li style:--i={i}>
			<div class="book" data-book={book.bookId}><div class="back"><Spine title={book.title} author={book.bookAuthor} src={book.coverUrl} /></div><div class="front"><Cover src={resizeCover(book.coverUrl, 'L')} title={book.title} author={book.bookAuthor} eager /></div></div>
			<div class="words"><Drawn thing={label(`${kind}, ${more}`, tints[i])} high="1.75rem" /><b>{book.title}</b>{#if book.bookAuthor}<span>{book.bookAuthor}</span>{/if}</div>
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
		position: relative;
		perspective: 900px;
		animation: sway 5s calc(var(--i) * -1.3s) ease-in-out infinite alternate;
	}
	.front {
		transform-origin: 0 50%;
		animation: turn-front 0.8s calc(0.5s + var(--i) * 0.3s) cubic-bezier(0.3, 0, 0.1, 1) backwards;
	}
	.back {
		position: absolute;
		inset: 0 auto 0 0;
		width: 17%;
		transform-origin: 0 50%;
		transform: rotateY(-90deg);
		animation: turn-back 0.8s calc(0.5s + var(--i) * 0.3s) cubic-bezier(0.3, 0, 0.1, 1) backwards;
	}
	.words {
		display: grid;
		gap: 0.375rem;
		min-width: 0;
		animation: fade-in 0.6s calc(0.85s + var(--i) * 0.3s) backwards;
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
		b {
			font-size: 2rem;
		}
		span {
			font-size: 1.125rem;
		}
	}
	@keyframes turn-front {
		from {
			transform: translateX(17%) rotateY(90deg);
		}
	}
	@keyframes turn-back {
		from {
			transform: none;
		}
	}
	@keyframes sway {
		from {
			translate: 0 -2px;
		}
		to {
			translate: 0 2px;
		}
	}
</style>
