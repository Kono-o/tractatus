<script lang="ts">
	import { count, shortDate } from '$lib/format';
	import { monthName } from '$lib/year';

	/** A year's calendar, with a light on every day something was done. The more, the brighter. */
	let { year, calendar, seen = false, still = false }: { year: number; calendar: Record<string, number>; /** Days can be asked about. */ seen?: boolean; still?: boolean } = $props();
	const most = $derived(Math.max(1, ...Object.values(calendar)));
	const now = new Date();
	const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
	const months = $derived(Array.from({ length: 12 }, (_, m) => {
		const first = (new Date(year, m, 1).getDay() + 6) % 7;
		const long = new Date(year, m + 1, 0).getDate();
		return Array.from({ length: long }, (_, d) => {
			const day = `${year}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`;
			const things = calendar[day] ?? 0;
			return { day, things, column: d ? undefined : first + 1, level: things ? 0.4 + 0.6 * Math.sqrt(things / most) : 0, ahead: day > today };
		});
	}));
	let over = $state<{ day: string; things: number } | null>(null);
	const point = (event: PointerEvent) => {
		const day = (event.target as HTMLElement).dataset.day;
		over = day ? { day, things: calendar[day] ?? 0 } : null;
	};
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={['months', { still }]} onpointermove={seen ? point : undefined} onpointerdown={seen ? point : undefined} onpointerleave={() => (over = null)}>
	{#each months as days, m (m)}
		<div class="month">
			<b>{monthName(m).slice(0, 3)}</b>
			<div class="days">
				{#each days as { day, things, column, level, ahead } (day)}
					<i data-day={seen ? day : undefined} class={{ some: things, ahead, on: over?.day === day }} style:grid-column-start={column} style:--level={level} style:--m={m}></i>
				{/each}
			</div>
		</div>
	{/each}
</div>
{#if seen}<p aria-live="polite">{#if over}{shortDate(over.day)}: {over.things ? count(over.things, 'thing') : 'nothing'}{:else}{count(Object.keys(calendar).length, 'day')} with something on them{/if}</p>{/if}

<style>
	.months {
		display: grid;
		grid-template-columns: repeat(var(--across, 3), minmax(0, 1fr));
		gap: var(--gap, 1rem 1.25rem);
	}
	b {
		display: block;
		margin-bottom: 0.375rem;
		font: 520 0.75rem/1 var(--ui);
		color: var(--hint);
	}
	.days {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
	}
	i {
		display: grid;
		place-items: center;
		aspect-ratio: 1;
	}
	i::before {
		content: '';
		width: 78%;
		height: 78%;
		border-radius: 30%;
		background: var(--quiet, var(--raised));
		transition: scale 0.25s var(--spring);
	}
	.ahead::before {
		opacity: 0.4;
	}
	.some::before {
		background: var(--hue);
		opacity: var(--level);
	}
	.on::before {
		scale: 1.2;
	}
	p {
		margin-top: 0.875rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.months:not(.still) .some::before {
		animation: light 0.5s calc(0.35s + var(--m) * 0.13s) var(--ease) backwards;
	}
	@keyframes light {
		from {
			scale: 0.2;
			opacity: 0;
		}
	}
</style>
