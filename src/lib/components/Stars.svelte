<script lang="ts">
	/** `quiet` leaves out the stars that were not given, where space is short. */
	let { value, size = 13, quiet = false }: { value: number; size?: number; quiet?: boolean } = $props();
	const PATH = 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z';
</script>

<span class={['stars', { best: value >= 5 }]} role="img" aria-label="{value} out of 5 stars" style:--s="{size}px">
	{#each [1, 2, 3, 4, 5] as n (n)}
		{const fill = $derived(Math.max(0, Math.min(1, value - n + 1)))}
		{#if fill || !quiet}
			<svg viewBox="0 0 24 24" aria-hidden="true" style:--n={n}>
				{#if !quiet}<path d={PATH} class="empty" />{/if}
				{#if fill}<path d={PATH} class="full" style:clip-path={fill < 1 ? 'inset(0 50% 0 0)' : undefined} />{/if}
			</svg>
		{/if}
	{/each}
</span>

<style>
	.stars {
		display: inline-flex;
		gap: 1px;
		vertical-align: -0.12em;
	}
	svg {
		width: var(--s);
		height: var(--s);
		overflow: visible;
	}
	.empty {
		fill: none;
		stroke: var(--feed-rule);
		stroke-width: 1.6;
	}
	.full {
		fill: var(--star);
	}
	/* All five is rare, and gives off a little light. */
	.best {
		filter: drop-shadow(0 0 calc(var(--s) * 0.32) color-mix(in srgb, var(--shine) 62%, transparent));
	}
	/* They pass it along when the thing they belong to is looked at. */
	@media (prefers-reduced-motion: no-preference) {
		:global(:is(a, article, li):hover) .best svg {
			animation: twinkle 0.55s var(--ease);
			animation-delay: calc(var(--n) * 55ms);
		}
	}
	@keyframes twinkle {
		40% { scale: 1.32; rotate: 14deg; }
	}
</style>
