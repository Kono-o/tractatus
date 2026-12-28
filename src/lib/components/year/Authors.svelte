<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import Fan from './Fan.svelte';

	/** The one read most, in their books, and who came after. */
	let { y }: { y: Year } = $props();
	const top = $derived(y.books.topAuthors[0]);
	const after = $derived(y.books.topAuthors.slice(1, 5));
</script>

<div class={['authors', { alone: after.length < 2 }]}>
	<div class="fan"><Fan books={top.covers} /></div>
	{#if after.length > 1}<ol start={2}>{#each after as { author, books }, i (author)}<li style:--i={i}><i>{i + 2}</i><span>{author}</span><b>{books}</b></li>{/each}</ol>{/if}
</div>

<style>
	.authors {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template: minmax(0, 1fr) auto / minmax(0, 1fr);
		gap: 0.75rem;
	}
	.alone {
		grid-template-rows: minmax(0, 1fr);
	}
	.fan {
		position: relative;
		container-type: size;
	}
	li {
		display: flex;
		align-items: baseline;
		gap: 0.75rem;
		padding-block: 0.25rem;
		font: 420 1.1875rem/1.25 var(--title);
		letter-spacing: -0.015em;
		animation: rise-in 0.6s calc(1s + var(--i) * 0.11s) var(--ease) backwards;
	}
	i,
	b {
		font: 500 0.9375rem/1 var(--ui);
		font-variant-numeric: tabular-nums;
		color: var(--muted);
	}
	i {
		width: 0.75rem;
	}
	span {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	@media (max-height: 640px) {
		li:nth-child(n + 3) {
			display: none;
		}
	}
	@media (min-width: 860px) {
		ol {
			width: min(100%, 27rem);
			margin-inline: auto;
		}
		li {
			font-size: 1.375rem;
		}
	}
</style>
