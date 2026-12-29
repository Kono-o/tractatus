<script lang="ts">
	import type { BookStats } from '$lib/api/schema';
	import { count } from '$lib/format';
	import { swap } from '$lib/motion';
	import Digits from './Digits.svelte';
	import Hung from './Hung.svelte';

	/** The average, and how it came about: ten bookmarks, half a star to five. */
	let { stats }: { stats: Pick<BookStats, 'average' | 'ratings' | 'distribution'> } = $props();
	let at = $state<number | null>(null);
	const label = (slot: number) => {
		const n = stats.distribution[slot];
		return { score: (slot + 1) / 2, n, share: Math.round((n * 100) / stats.ratings) };
	};
	const parts = $derived(
		stats.distribution.map((_, slot) => {
			const { score, n, share } = label(slot);
			return { n, label: slot === 0 ? '½' : slot % 2 ? String(score) : '', said: `${score} stars, ${count(n, 'rating')}, ${share}%` };
		})
	);
	const seen = $derived(at === null ? null : label(at));
</script>

<div class="ratings" data-hue="lilac">
	<p class="average">
		{#if seen}{#key at}<b in:swap={{ duration: 160 }}>{seen.score}<small>★</small></b>{/key}<span>{count(seen.n, 'rating')}, {seen.share}%</span>
		{:else}<b><Digits of={stats.average?.toFixed(1) ?? ''} /></b><span>{count(stats.ratings, 'rating')}</span>{/if}
	</p>
	<div class="chart"><Hung {parts} bind:at name="Ratings from half a star to five" /></div>
</div>

<style>
	.ratings {
		display: grid;
		grid-template-columns: 6.25rem minmax(0, 1fr);
		align-items: start;
		gap: 1.25rem;
	}
	.average {
		padding-top: 1rem;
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
	.chart {
		container-type: inline-size;
		max-width: 20rem;
	}
	small {
		color: var(--hue);
	}
</style>
