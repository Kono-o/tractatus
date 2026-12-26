<script lang="ts">
	import type { BookStats } from '$lib/api/schema';
	import { count } from '$lib/format';
	import { swap } from '$lib/motion';
	import Digits from './Digits.svelte';

	/** The average, and how it came about: ten columns, half a star to five. */
	let { stats }: { stats: Pick<BookStats, 'average' | 'ratings' | 'distribution'> } = $props();
	const peak = $derived(Math.max(1, ...stats.distribution));
	let at = $state<number | null>(null);
	const label = (slot: number) => {
		const n = stats.distribution[slot];
		return { score: (slot + 1) / 2, n, share: Math.round((n * 100) / stats.ratings) };
	};
	const seen = $derived(at === null ? null : label(at));
</script>

<div class="ratings" data-hue="butter">
	<p class="average">
		{#if seen}{#key at}<b in:swap={{ duration: 160 }}>{seen.score}<small>★</small></b>{/key}<span>{count(seen.n, 'rating')}, {seen.share}%</span>
		{:else}<b><Digits of={stats.average?.toFixed(1) ?? ''} /></b><span>{count(stats.ratings, 'rating')}</span>{/if}
	</p>
	<div class="columns" role="group" aria-label="Ratings from half a star to five" onpointerleave={(e) => e.pointerType === 'mouse' && (at = null)}>
		{#each stats.distribution as votes, slot (slot)}
			{const { score, n, share } = $derived(label(slot))}
			<button type="button" class={{ on: at === slot, dim: at !== null && at !== slot }} aria-label="{score} stars, {count(n, 'rating')}, {share}%"
				onpointerenter={(e) => e.pointerType === 'mouse' && (at = slot)} onfocus={() => (at = slot)} onblur={() => (at = null)} onclick={() => (at = slot)}>
				<i style:--h={votes / peak} style:--i={slot}></i>
			</button>
		{/each}
		<span>½</span><span>5</span>
	</div>
</div>

<style>
	.ratings {
		display: grid;
		grid-template-columns: 6.25rem minmax(0, 1fr);
		align-items: end;
		gap: 1.25rem;
	}
	.average {
		padding-bottom: 1.25rem;
	}
	b {
		display: block;
		font: 330 3.25rem/0.95 var(--title);
		letter-spacing: -0.045em;
		font-variant-numeric: lining-nums;
	}
	small {
		margin-left: 0.125rem;
		font-size: 1.25rem;
		vertical-align: 0.9rem;
	}
	.average span {
		display: block;
		margin-top: 0.375rem;
		font-size: 0.8125rem;
		white-space: nowrap;
		color: var(--hint);
	}
	.columns {
		display: grid;
		grid-template-columns: repeat(10, minmax(0, 1fr));
		max-width: 20rem;
	}
	/* The whole height answers to a finger, not only the coloured part. */
	button {
		display: flex;
		align-items: end;
		height: 5rem;
		padding-inline: 1.5px;
	}
	button:focus-visible {
		border-radius: 4px;
	}
	i {
		width: 100%;
		height: max(3px, calc(var(--h) * 100%));
		border-radius: 4px 4px 1px 1px;
		/* Light collects at the top of each. */
		background: linear-gradient(var(--hue), color-mix(in srgb, var(--hue) 62%, transparent));
		transform-origin: bottom;
		animation: grow 0.6s var(--ease) backwards;
		animation-delay: calc(var(--i) * 28ms);
		transition: opacity 0.2s, box-shadow 0.3s, translate 0.3s var(--spring);
	}
	.on i {
		translate: 0 -2px;
		box-shadow: 0 -2px 18px color-mix(in srgb, var(--hue) 65%, transparent);
	}
	small {
		color: var(--hue);
		filter: drop-shadow(0 0 6px color-mix(in srgb, var(--hue) 60%, transparent));
	}
	.dim i {
		opacity: 0.32;
	}
	.columns > span {
		grid-column: 1;
		padding-top: 0.375rem;
		text-align: center;
		font: 500 0.75rem/1 var(--ui);
		color: var(--hint);
	}
	.columns > span:last-child {
		grid-column: 10;
	}
	@keyframes grow {
		from {
			transform: scaleY(0);
		}
	}
</style>
