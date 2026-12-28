<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import type { YearBook } from '$lib/api/schema';
	import Cover from '../Cover.svelte';

	/** All the year's books in columns that go up and down past each other. */
	let { books }: { books: YearBook[] } = $props();
	const COLUMNS = 4;
	const columns = $derived.by(() => {
		const some = books.slice(0, 32);
		// With few of them every column has them all, each beginning somewhere else.
		if (some.length < 20) return Array.from({ length: COLUMNS }, (_, c) => some.map((_, i) => some[(i + Math.round((c * some.length) / COLUMNS)) % some.length]).slice(0, 9));
		return Array.from({ length: COLUMNS }, (_, c) => some.filter((_, i) => i % COLUMNS === c));
	});
</script>

<div class="wall">
	{#each columns as column, c (c)}
		<div class="column" style:--c={c} style:--long="{column.length * 7}s">
			{#each [...column, ...column] as { bookId, title, bookAuthor, coverUrl }, i (`${bookId} ${i}`)}
				<div class="one"><Cover src={resizeCover(coverUrl, 'M')} {title} author={bookAuthor} eager /></div>
			{/each}
		</div>
	{/each}
</div>

<style>
	.wall {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.875rem;
		width: max(100%, 25rem);
		left: 50%;
		translate: -50%;
		overflow: hidden;
		mask: linear-gradient(transparent, #000 16%, #000 84%, transparent);
		animation: up 1.1s 0.25s var(--ease) backwards;
	}
	.column {
		animation: pass var(--long) linear infinite;
	}
	.column:nth-child(even) {
		animation-direction: reverse;
	}
	.one {
		padding-bottom: 0.875rem;
	}
	@keyframes pass {
		to {
			transform: translateY(-50%);
		}
	}
	@keyframes up {
		from {
			opacity: 0;
			transform: translateY(12cqh);
		}
	}
</style>
