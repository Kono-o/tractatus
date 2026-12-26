<script lang="ts">
	import Heart from '@lucide/svelte/icons/heart';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import AlignLeft from '@lucide/svelte/icons/align-left';
	import type { LogCard } from '$lib/api/schema';
	import Star from '@lucide/svelte/icons/star';
	import Stars from './Stars.svelte';

	let { log, compact = false }: { log: LogCard; compact?: boolean } = $props();
	const size = $derived(compact ? 11 : 14);
</script>

{#if log.rating || log.liked || log.reread || log.review || compact}
	<span class={["marks", { compact }]}>
		{#if log.rating && compact}<span class="score" role="img" aria-label="{log.rating} out of 5 stars"><Star {size} fill="currentColor" aria-hidden="true" />{log.rating}</span>
		{:else if log.rating}<Stars value={log.rating} {size} quiet />{/if}
		{#if log.liked}<Heart {size} fill="var(--heart)" color="var(--heart)" aria-label="Loved it" />{/if}
		{#if log.reread}<RotateCcw {size} aria-label="Reread" />{/if}
		{#if log.review}<AlignLeft {size} aria-label="Reviewed" />{/if}
	</span>
{/if}

<style>
	.marks { display: flex; align-items: center; gap: 0.375rem; color: var(--hint); }
	/* Under a small cover there is no room for five of them. */
	.compact { gap: 0.1875rem; min-height: 0.875rem; }
	.score {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 0.125rem;
		margin-right: auto;
		font: 550 0.75rem/1 var(--ui);
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}
	.score :global(svg) { flex: none; color: var(--star); }
	.marks > :global(svg) { flex: none; }
	.marks > :global(.lucide-heart) { filter: drop-shadow(0 0 4px color-mix(in srgb, var(--heart) 50%, transparent)); }
</style>
