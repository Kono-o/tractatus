<script lang="ts">
	import Heart from '@lucide/svelte/icons/heart';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import AlignLeft from '@lucide/svelte/icons/align-left';
	import type { LogCard } from '$lib/api/schema';
	import Stars from './Stars.svelte';

	let { log, compact = false }: { log: LogCard; compact?: boolean } = $props();
	const size = $derived(compact ? 11 : 14);
</script>

{#if log.rating || log.liked || log.reread || log.review || compact}
	<span class={["marks", { compact }]}>
		{#if log.rating}<Stars value={log.rating} {size} quiet />{/if}
		{#if log.liked}<Heart {size} fill="var(--heart)" color="var(--heart)" aria-label="Loved it" />{/if}
		{#if log.reread}<RotateCcw {size} aria-label="Reread" />{/if}
		{#if log.review}<AlignLeft {size} aria-label="Reviewed" />{/if}
	</span>
{/if}

<style>
	.marks { display: flex; align-items: center; gap: 0.375rem; color: var(--hint); }
	.compact { gap: 0.25rem; min-height: 0.75rem; }
	.marks > :global(svg) { flex: none; }
	.marks > :global(.lucide-heart) { filter: drop-shadow(0 0 4px color-mix(in srgb, var(--heart) 50%, transparent)); }
</style>
