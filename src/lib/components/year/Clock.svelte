<script lang="ts">
	import { partOfDay, peak } from '$lib/year';

	/** The hours of the day, midnight at the top, and how much was done in each. */
	let { hours }: { hours: number[] } = $props();
	const most = $derived(Math.max(1, ...hours));
	const all = $derived(hours.reduce((a, b) => a + b, 0));
	let over = $state<number | null>(null);
	const at = $derived(over ?? peak(hours));
	const say = (h: number) => `${String(h).padStart(2, '0')}:00`;
	/** A slice of the ring from 22 out, as far as there is something to show for it. */
	function slice(h: number, reach: number): string {
		const [from, to] = [(h * 15 - 90 + 1.4) * (Math.PI / 180), ((h + 1) * 15 - 90 - 1.4) * (Math.PI / 180)];
		const p = (r: number, a: number) => `${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`;
		return `M${p(22, from)}L${p(reach, from)}A${reach} ${reach} 0 0 1 ${p(reach, to)}L${p(22, to)}A22 22 0 0 0 ${p(22, from)}Z`;
	}
</script>

<div class="clock" role="img" aria-label="Most at {say(peak(hours))}, {partOfDay(peak(hours))}">
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<svg viewBox="0 0 100 100" onpointerleave={() => (over = null)}>
		{#each hours as n, h (h)}
			<g onpointerenter={() => (over = h)} onpointerdown={() => (over = h)} class={{ on: at === h }}>
				<path d={slice(h, 49)} class="room" />
				{#if n}<path d={slice(h, 24 + 25 * Math.sqrt(n / most))} class="full" style:--h={h} />{/if}
			</g>
		{/each}
	</svg>
	<p><b>{say(at)}</b><span>{Math.round((hours[at] / Math.max(1, all)) * 100)}%</span></p>
</div>

<style>
	.clock {
		position: relative;
		width: 100%;
		max-width: 15rem;
		margin-inline: auto;
	}
	svg {
		display: block;
	}
	.room {
		fill: var(--raised);
		opacity: 0.55;
	}
	.full {
		fill: var(--hue);
		opacity: 0.62;
		transform-origin: 50px 50px;
		animation: out 0.6s calc(var(--h) * 22ms) var(--ease) backwards;
		transition: opacity 0.2s;
	}
	.on .full {
		opacity: 1;
	}
	p {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		pointer-events: none;
	}
	b {
		font: 400 1.375rem/1 var(--title);
		font-variant-numeric: lining-nums tabular-nums;
		letter-spacing: -0.03em;
	}
	span {
		margin-top: 0.1875rem;
		font: 500 0.75rem/1 var(--ui);
		color: var(--hint);
	}
	@keyframes out {
		from {
			transform: scale(0.45);
			opacity: 0;
		}
	}
</style>
