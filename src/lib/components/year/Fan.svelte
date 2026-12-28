<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import type { Favorite } from '$lib/api/schema';
	import Cover from '../Cover.svelte';

	/** A few books held in one hand. */
	let { books }: { books: Favorite[] } = $props();
	const held = $derived(books.slice(0, 5));
	const middle = $derived((held.length - 1) / 2);
</script>

<div class="fan" style:--many={held.length}>
	{#each held as { bookId, title, bookAuthor, coverUrl }, i (`${bookId} ${i}`)}
		<div class="one" style:--i={i} style:--off={i - middle} style:--far={Math.abs(i - middle)}><Cover src={resizeCover(coverUrl, 'L')} {title} author={bookAuthor} eager /></div>
	{/each}
</div>

<style>
	.fan {
		--wide: min(60cqw, 54cqh, 19rem);
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
	}
	.one {
		--apart: min(calc((92cqw - var(--wide)) / max(1, var(--many) - 1)), calc(var(--wide) * 0.52));
		grid-area: 1 / 1;
		width: calc(var(--wide) * (1 - 0.05 * (var(--many) - 1)));
		transform: translate(calc(var(--off) * var(--apart)), calc(var(--far) * var(--far) * 2.2cqmin)) rotate(calc(var(--off) * 6deg));
		animation: spread 1s calc(0.35s + var(--i) * 80ms) var(--ease) backwards;
	}
	@keyframes spread {
		from {
			opacity: 0;
			transform: translate(0, 24cqh) rotate(0deg);
		}
	}
</style>
