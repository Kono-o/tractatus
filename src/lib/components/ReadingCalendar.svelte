<script lang="ts">
	import Cover from './Cover.svelte';
	import { resizeCover } from '$lib/api/books';
	import { count } from '$lib/format';
	import type { OwnLog } from '$lib/api/schema';

	let { logs, month = $bindable(0) }: { logs: OwnLog[]; month: number } = $props();
	const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
	const shelves = $derived.by(() => {
		const values = Array.from({ length: 12 }, (): OwnLog[] => []);
		for (const log of logs) if (log.endDate) values[Number(log.endDate.slice(5, 7)) - 1].push(log);
		return values;
	});
	const totals = $derived(shelves.map((shelf) => shelf.length));
	const peak = $derived(Math.max(...totals));
	const busiest = $derived(names.filter((_, i) => totals[i] === peak));
</script>

<div class="calendar" role="group" aria-label="Filter finished books by month">
	{#each names as name, i (name)}
		{const n = $derived(totals[i])}
		<button type="button" aria-label="{name}, {count(n, 'book')}" aria-pressed={month === i + 1}
			disabled={!n && month !== i + 1} onclick={() => (month = month === i + 1 ? 0 : i + 1)}>
			<span class="books" aria-hidden="true">
				{#each shelves[i].slice(0, 3) as log, j (log.id)}
					<span style:--offset={j - (Math.min(n, 3) - 1) / 2}>
						<Cover src={resizeCover(log.coverUrl, 'S')} title={log.title} />
					</span>
				{/each}
			</span>
			<span>{name.slice(0, 3)}</span>
			<b>{n || '–'}</b>
		</button>
	{/each}
</div>
<div class="caption" aria-live="polite">
	{#if month}
		<span>{names[month - 1]} · {count(totals[month - 1], 'book')}</span>
		<button type="button" class="link" onclick={() => (month = 0)}>All months</button>
	{:else if peak && busiest.length === 1}
		<span>Most books finished in {busiest[0]} · {peak}</span>
	{:else}
		<span>Finished books in {count(totals.filter(Boolean).length, 'month')}</span>
	{/if}
</div>

<style>
	.calendar {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: clamp(2px, 0.75vw, 8px);
	}
	.calendar button {
		display: grid;
		justify-items: center;
		gap: 0.25rem;
		padding: 0.5rem 0 0.375rem;
		font: 500 0.6875rem/1.2 var(--ui);
		color: var(--muted);
		border-radius: var(--radius);
		background: var(--surf);
		border: 1px solid transparent;
		transition: background 180ms, color 180ms;
	}
	.calendar button:disabled { background: transparent; border-color: var(--rule); color: var(--hint); }
	.calendar button:enabled:hover { border-color: var(--muted); }
	.calendar button[aria-pressed='true'] { background: var(--ink); color: var(--bg); }
	b { font: 400 1rem/1 var(--dm); color: var(--ink); }
	:is(:disabled, [aria-pressed='true']) b { color: inherit; }
	.books {
		display: grid;
		place-items: center;
		height: 2.0625rem;
	}
	.books > span {
		grid-area: 1 / 1;
		width: 1.25rem;
		transform-origin: center bottom;
		transform: translateX(calc(var(--offset) * 5px)) rotate(calc(var(--offset) * 8deg));
		transition: transform 220ms var(--ease);
	}
	button:is(:hover, :focus-visible, [aria-pressed='true']) .books > span {
		transform: translate(calc(var(--offset) * 6px), -2px) rotate(calc(var(--offset) * 13deg));
	}
	:disabled .books::before {
		content: '';
		width: 1.125rem;
		height: 1.6875rem;
		border: 1px dashed var(--feed-rule);
		border-radius: 2px;
	}
	.caption {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 2.75rem;
		color: var(--hint);
		font-size: 0.75rem;
	}
	.caption button { min-height: 2.75rem; color: var(--ink); }
	@media (min-width: 630px) {
		.calendar { grid-template-columns: repeat(12, minmax(0, 1fr)); }
	}
</style>
