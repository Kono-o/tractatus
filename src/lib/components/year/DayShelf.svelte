<script lang="ts">
	import { label } from '$lib/slides';
	import { clockAt, peak } from '$lib/year';
	import Spine from '../Spine.svelte';
	import Drawn from './Drawn.svelte';

	/** The hours of a day as books, each as tall as that hour was busy: the morning, and after it the evening. They are the reader's own books, as long as there are any. */
	let { hours, usual = null, books = [], ink = null, ask = false }: {
		hours: number[]; usual?: number | null; books?: readonly { title: string; bookAuthor?: string | null; coverUrl?: string | null }[];
		/** The busiest has a label of this colour. */
		ink?: string | null;
		/** Each can be asked about. */
		ask?: boolean;
	} = $props();
	const most = $derived(Math.max(1, ...hours));
	const all = $derived(Math.max(1, hours.reduce((a, b) => a + b, 0)));
	const top = $derived(usual ?? (hours.some(Boolean) ? peak(hours) : -1));
	let over = $state<number | null>(null);
	const at = $derived(over ?? top);
	const of = (hour: number) => (books.length ? books[(hour * 7) % books.length] : { title: `The hour of ${clockAt(hour)}`, bookAuthor: null, coverUrl: null });
	const point = (event: PointerEvent) => {
		const hour = (event.target as HTMLElement).closest<HTMLElement>('[data-hour]')?.dataset.hour;
		over = hour ? Number(hour) : null;
	};
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={['day', { labelled: ink }]} role="img" aria-label={top < 0 ? 'Nothing yet' : `Mostly around ${clockAt(top)}`} onpointermove={ask ? point : undefined} onpointerdown={ask ? point : undefined} onpointerleave={() => (over = null)}>
	{#each [0, 12] as from (from)}
		<div class="half">
			<div class="row">
				{#each hours.slice(from, from + 12) as n, i (i)}
					{const hour = from + i}
					<div data-hour={hour} class={{ at: hour === at, none: !n }} style:--h={hour}>
						{#if hour === at}<em>{#if ink}<Drawn thing={label(clockAt(hour), ink, hour > 6 && hour < 18 ? 'time' : 'hour')} high="1.75rem" />{:else}{clockAt(hour)}{/if}</em>{/if}
						<span style:height="{n ? 14 + 86 * Math.sqrt(n / most) : 0}%">{#if n}<Spine title={of(hour).title} author={of(hour).bookAuthor} src={of(hour).coverUrl} />{/if}</span>
					</div>
				{/each}
			</div>
			<p aria-hidden="true">{#each [0, 3, 6, 9] as h (h)}<span>{clockAt(from + h)}</span>{/each}</p>
		</div>
	{/each}
	{#if ask}<p class="said" aria-live="polite">{Math.round((hours[at] / all) * 100)}% of it between {clockAt(at)} and {clockAt((at + 1) % 24)}</p>{/if}
</div>

<style>
	.day {
		display: grid;
		grid-template-rows: repeat(2, minmax(0, 1fr));
		gap: 1.25rem;
		width: 100%;
		height: 100%;
	}
	.half {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		min-width: 0;
	}
	.row {
		display: grid;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		border-bottom: 5px solid var(--board, var(--raised));
		border-radius: 0 0 3px 3px;
	}
	.row > div {
		position: relative;
		display: flex;
		align-items: flex-end;
		padding: 1.75rem 0.5px 0;
	}
	.labelled .row > div {
		padding-top: 2.75rem;
	}
	.row > div > span {
		display: block;
		width: 100%;
		opacity: 0.74;
		transform-origin: bottom;
		transition: opacity 0.25s, translate 0.45s var(--spring);
		animation: grow 0.8s calc(0.25s + var(--h) * 38ms) var(--ease) backwards;
	}
	.at > span {
		opacity: 1;
		translate: 0 -0.375rem;
	}
	em {
		position: absolute;
		top: 0;
		left: 50%;
		translate: -50%;
		font: 580 0.9375rem/1 var(--ui);
		white-space: nowrap;
		animation: fade-in 0.5s 0.1s backwards;
	}
	/* It would stand out over the side. */
	.row > :first-child em {
		left: 0;
		translate: none;
	}
	.row > :last-child em {
		left: auto;
		right: 0;
		translate: none;
	}
	p {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		padding-top: 0.5rem;
		font: 500 0.8125rem/1 var(--ui);
		color: var(--hint);
	}
	.said {
		display: block;
		padding: 0;
		font-size: 0.875rem;
		line-height: 1.3;
	}
	.day:has(.said) {
		grid-template-rows: repeat(2, minmax(0, 1fr)) auto;
		gap: 0.75rem;
	}
	@keyframes grow {
		from {
			opacity: 0;
			transform: translateY(-3rem);
		}
	}
</style>
