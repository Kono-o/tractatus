<script lang="ts">
	import { count } from '$lib/format';
	import type { OwnLog } from '$lib/api/schema';
	import { girth } from '$lib/spine';
	import { countPages, pagesOf } from '$lib/stores/pages.svelte';
	import Spine from './Spine.svelte';

	/** The year as twelve piles of books lying flat. A long book has a thick spine. Tap a month to see only that. */
	let { logs, month = $bindable(0) }: { logs: OwnLog[]; month: number } = $props();
	const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
	const piles = $derived.by(() => {
		const values = Array.from({ length: 12 }, (): OwnLog[] => []);
		for (const log of logs) if (log.endDate) values[Number(log.endDate.slice(5, 7)) - 1].push(log);
		return values;
	});
	$effect(() => void countPages(logs.filter(({ endDate }) => endDate)));
	const thickness = (log: OwnLog) => Math.max(3.5, Math.min(18, 80 * girth(pagesOf(log))));
	const tallest = $derived(Math.max(1, ...piles.map((pile) => pile.reduce((sum, log) => sum + thickness(log) + 1, 0))));
	/** Busy months are pressed to fit, and a quiet year gets thicker spines instead of empty air. */
	const squeeze = $derived(Math.min(1.15, 120 / tallest));
	let over = $state<number | null>(null);
	const shown = $derived(over ?? (month ? month - 1 : null));
	const best = $derived(piles.reduce((best, pile, i) => (pile.length > piles[best].length ? i : best), 0));
</script>

<div class="piles" style:--tall="{Math.ceil(tallest * squeeze)}px" role="group" aria-label="Filter finished books by month" onpointerleave={() => (over = null)}>
	{#each NAMES as name, i (name)}
		<button type="button" aria-label="{name}, {count(piles[i].length, 'book')}" aria-pressed={month === i + 1} class={{ dim: month && month !== i + 1 }}
			disabled={!piles[i].length && month !== i + 1} onpointerenter={(e) => e.pointerType === 'mouse' && (over = i)} onclick={() => (month = month === i + 1 ? 0 : i + 1)}>
			<span class="pile" aria-hidden="true">
				{#each piles[i].toReversed() as log, n (log.id)}
					{const nudge = $derived((log.title.length * 7) % 5)}
					<i style:height="{(thickness(log) * squeeze).toFixed(1)}px" style:margin-inline="{nudge}px {4 - nudge}px" style:--i={i + n}><Spine title={log.title} src={log.coverUrl} lying plain /></i>
				{/each}
			</span>
			<span class="name"><span>{name.slice(0, 3)}</span><span>{name[0]}</span></span>
		</button>
	{/each}
</div>
<p aria-live="polite">
	{#if shown !== null}{count(piles[shown].length, 'book')} in {NAMES[shown]}
	{:else}Most in {NAMES[best]}, with {count(piles[best].length, 'book')}{/if}
	{#if month}<button type="button" class="link" onclick={() => (month = 0)}>All months</button>{/if}
</p>

<style>
	.piles {
		display: grid;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		border-radius: var(--radius);
	}
	button:not(.link) {
		display: grid;
		grid-template-rows: 1fr auto;
		height: calc(max(var(--tall), 3rem) + 1.75rem);
		border-radius: 0.5rem;
		transition: opacity 0.25s;
	}
	.dim {
		opacity: 0.35;
	}
	.dim:hover {
		opacity: 0.8;
	}
	.pile {
		display: flex;
		flex-direction: column;
		justify-content: end;
		gap: 1px;
		padding: 0 clamp(1px, 0.4vw, 5px) 1px;
		border-bottom: 2px solid var(--raised);
	}
	i {
		flex: none;
		animation: settle 0.5s var(--ease) backwards;
		animation-delay: calc(var(--i) * 25ms);
		transition: translate 0.3s var(--spring);
	}
	button:hover:enabled i:nth-child(odd) {
		translate: 1.5px 0;
	}
	button:hover:enabled i:nth-child(even) {
		translate: -1.5px 0;
	}
	.name {
		padding-top: 0.5rem;
		font: 500 0.75rem/1 var(--ui);
		color: var(--hint);
	}
	:enabled .name {
		color: var(--muted);
	}
	[aria-pressed='true'] .name {
		color: var(--ink);
	}
	.name > :first-child {
		display: none;
	}
	p {
		display: flex;
		justify-content: space-between;
		min-height: 1.5rem;
		margin-top: 0.75rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	@media (min-width: 480px) {
		.name > :first-child {
			display: inline;
		}
		.name > :last-child {
			display: none;
		}
	}
	@keyframes settle {
		from {
			opacity: 0;
			transform: translateY(-14px);
		}
	}
</style>
