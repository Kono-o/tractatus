<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import type { BookStats } from '$lib/api/schema';
	import { count } from '$lib/format';

	let { stats }: { stats: Pick<BookStats, 'average' | 'ratings' | 'distribution'> } = $props();
	const peak = $derived(Math.max(1, ...stats.distribution));
	// Start at the most common score, choosing the higher one in a tie.
	let selected = $state<number | null>(null);
	const slot = $derived(selected ?? Math.max(0, stats.distribution.lastIndexOf(peak)));
	const n = $derived(stats.distribution[slot]);
	const score = $derived((slot + 1) / 2);
	const share = $derived(Math.round(n * 100 / stats.ratings));
</script>

<div class="ratings">
	<div class="fan" role="img" aria-label="{stats.average?.toFixed(1)} average from {count(stats.ratings, 'rating')}">
		<svg viewBox="-108 -105 216 116" aria-hidden="true">
			{#each stats.distribution as votes, i (i)}
				<g transform="rotate({(i - 4.5) * 18})">
					{#each [0, 1, 2, 3] as line (line)}
						<g transform="rotate({(line - 1.5) * 3.6})">
							<path d="M0 -54V-98" stroke="var(--rule)" stroke-width="2.5" />
							<path class="ink" d="M0 -54V-98" pathLength="100" stroke-dasharray="100"
								stroke-dashoffset={100 - 100 * votes / peak} stroke-width="2.5"
								stroke={i === slot ? 'var(--ink)' : 'var(--hint)'} />
						</g>
					{/each}
					{#if i === slot}<path d="M0 -53l-3 5h6Z" fill="var(--ink)" />{/if}
				</g>
			{/each}
		</svg>
		<b>{stats.average?.toFixed(1)}</b>
		<span class="low">½</span><span class="high">5</span>
	</div>
	<div>
		<p>{count(stats.ratings, 'rating')}</p>
		<div class="inspect" role="group" aria-label="Explore ratings">
			<button type="button" class="iconbtn" aria-label="Lower rating" onclick={() => (selected = (slot + 9) % 10)}><ChevronLeft size={18} /></button>
			<div aria-live="polite">
				<strong>{score} ★</strong>
				<small>{count(n, 'rating')} · {share}%</small>
			</div>
			<button type="button" class="iconbtn" aria-label="Higher rating" onclick={() => (selected = (slot + 1) % 10)}><ChevronRight size={18} /></button>
		</div>
	</div>
</div>

<style>
	.ratings { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 1rem 2rem; }
	.fan { width: min(100%, 14rem); position: relative; }
	.ink { transition: stroke 180ms; }
	b { position: absolute; bottom: 6%; left: 50%; translate: -50%; font: 400 2rem/1 var(--dm); }
	.low, .high { position: absolute; bottom: 0; font: 0.6875rem var(--mono); color: var(--hint); }
	.low { left: 8%; }
	.high { right: 8%; }
	p { color: var(--muted); text-align: center; font-size: 0.8125rem; margin-bottom: 0.5rem; }
	.inspect {
		display: grid;
		grid-template-columns: auto minmax(8rem, 1fr) auto;
		text-align: center;
		align-items: center;
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		padding: 0.25rem;
	}
	.iconbtn { width: 2.75rem; height: 2.75rem; }
	strong { font: 400 1.125rem var(--dm); }
	small { display: block; color: var(--hint); font-size: 0.75rem; }
</style>
