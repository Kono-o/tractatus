<script lang="ts">
	import { count, shortDate } from '$lib/format';
	import { monthName } from '$lib/year';

	/** A year as a bookcase: a shelf for every month and a book for every day something was done, taller the more it was. */
	let { year, calendar, inks, ask = false, still = false }: {
		year: number; calendar: Record<string, number>;
		/** One for each month. In the colour of the place it is in when there are none. */
		inks?: readonly string[];
		/** Days can be asked about. */
		ask?: boolean; still?: boolean;
	} = $props();
	const most = $derived(Math.max(1, ...Object.values(calendar)));
	const months = $derived(Array.from({ length: 12 }, (_, m) =>
		Array.from({ length: new Date(year, m + 1, 0).getDate() }, (_, d) => {
			const day = `${year}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`;
			const things = calendar[day] ?? 0;
			// No two books are quite the same height.
			return { day, things, tall: things ? 38 + 56 * Math.sqrt(things / most) + ((d * 7 + m * 3) % 5) * 1.5 : 0 };
		})
	));
	let over = $state<string | null>(null);
	const point = (event: PointerEvent) => (over = (event.target as HTMLElement).dataset.day ?? null);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={['case', { still }]} role="img" aria-label="Something on {count(Object.keys(calendar).length, 'day')}" onpointermove={ask ? point : undefined} onpointerdown={ask ? point : undefined} onpointerleave={() => (over = null)}>
	{#each months as days, m (m)}
		<div class="shelf" style:--ink={inks?.[m] ?? 'var(--hue)'} style:--m={m}>
			<b>{monthName(m).slice(0, 3)}</b>
			<div class="days">
				{#each days as { day, things, tall }, d (day)}<i data-day={ask ? day : undefined} class={{ on: over === day }} style:--d={d}>{#if things}<span style:height="{tall.toFixed(0)}%"></span>{/if}</i>{/each}
			</div>
		</div>
	{/each}
</div>
{#if ask}<p aria-live="polite">{#if over}{shortDate(over)}: {calendar[over] ? count(calendar[over], 'thing') : 'nothing'}{:else}{count(Object.keys(calendar).length, 'day')} with something on them{/if}</p>{/if}

<style>
	.case {
		display: grid;
		grid-template-columns: repeat(var(--across, 1), minmax(0, 1fr));
		grid-auto-rows: minmax(0, 1fr);
		gap: var(--gap, 0.5rem 1.5rem);
		width: 100%;
		height: var(--high, 100%);
	}
	.shelf {
		display: grid;
		grid-template-columns: 2.25rem minmax(0, 1fr);
		align-items: end;
		min-height: 0;
	}
	b {
		font: 520 0.8125rem/1 var(--ui);
		color: var(--muted);
	}
	.days {
		display: grid;
		grid-template-columns: repeat(31, minmax(0, 1fr));
		height: 100%;
		border-bottom: 3px solid var(--board, var(--raised));
		border-radius: 0 0 2px 2px;
	}
	i {
		display: flex;
		align-items: flex-end;
		height: 100%;
		padding-right: 1px;
	}
	span {
		width: 100%;
		border-radius: 1.5px 1.5px 0 0;
		background: var(--weave, none) 0 0 / 4.5rem, var(--ink);
		pointer-events: none;
		transition: scale 0.25s var(--spring);
		transform-origin: bottom;
	}
	/* Neighbours can be told apart. */
	i:nth-child(3n + 1) span {
		filter: brightness(0.84);
	}
	i:nth-child(4n) span {
		filter: brightness(1.13);
	}
	.on span {
		scale: 1 1.18;
	}
	p {
		margin-top: 0.875rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.case:not(.still) span {
		animation: stand 0.5s calc(0.25s + var(--m) * 0.11s + var(--d) * 9ms) var(--ease) backwards;
	}
	@keyframes stand {
		from {
			transform: scaleY(0);
		}
	}
</style>
