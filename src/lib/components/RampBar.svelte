<script lang="ts">
	import { MOST, add, move, remove, strip, type Ramp } from '$lib/ramps';
	import { buzz } from '$lib/touch';

	/**
	 * A theme laid out flat: where it fades out at the left, where it is brightest at the right, and the
	 * points its colours come from. They are dragged along it, and a tap between them adds one.
	 */
	let { ramp, at = $bindable(), onchange }: { ramp: Ramp; /** Which one is in hand. */ at: number; onchange: (ramp: Ramp) => void } = $props();

	let bar: HTMLElement;
	const points: HTMLElement[] = $state([]);

	/** Where on the bar a finger is, from 0 to 1. A point at the end is as much in it as the others. */
	function place(x: number): number {
		const { left, width, height } = bar.getBoundingClientRect();
		return Math.min(1, Math.max(0, (x - left - height / 2) / (width - height)));
	}
	let dragging = $state(-1);
	function press(event: PointerEvent) {
		if (event.button) return;
		const to = place(event.clientX);
		const { width, height } = bar.getBoundingClientRect();
		const near = ramp.reduce((best, one, n) => (Math.abs(one.at - to) < Math.abs(ramp[best].at - to) ? n : best), 0);
		const found = Math.abs(ramp[near].at - to) * (width - height) < 24 ? { ramp, i: near } : add(ramp, to);
		// With no room for another, the nearest one is meant.
		const { ramp: next, i: which } = found ?? { ramp, i: near };
		if (next !== ramp) onchange(next);
		at = dragging = which;
		buzz('tick');
		bar.setPointerCapture(event.pointerId);
		event.preventDefault();
		requestAnimationFrame(() => points[which]?.focus({ preventScroll: true }));
	}
	function drag(event: PointerEvent) {
		if (dragging >= 0) onchange(move(ramp, dragging, place(event.clientX)));
	}
	function keys(event: KeyboardEvent, n: number) {
		const by = { ArrowRight: 0.02, ArrowUp: 0.02, ArrowLeft: -0.02, ArrowDown: -0.02 }[event.key];
		if (by) onchange(move(ramp, n, ramp[n].at + by));
		else if (event.key === 'Delete' || event.key === 'Backspace') drop();
		else return;
		event.preventDefault();
	}
	/** Takes away the one in hand. */
	export function drop(): void {
		const next = remove(ramp, at);
		if (next === ramp) return;
		const focused = points.includes(document.activeElement as HTMLElement);
		at = Math.max(0, at - 1);
		onchange(next);
		buzz('tick');
		if (focused) points[at]?.focus({ preventScroll: true });
	}
</script>

<div>
	<!-- svelte-ignore a11y_no_static_element_interactions -- every point in it is a slider of its own -->
	<div class="bar" bind:this={bar} style:background={strip(ramp)} style:cursor={ramp.length < MOST ? 'copy' : 'pointer'} onpointerdown={press} onpointermove={drag} onpointerup={() => (dragging = -1)} onpointercancel={() => (dragging = -1)}>
		{#each ramp as { at: where, hex }, n (n)}
			<span
				bind:this={points[n]} role="slider" tabindex="0" class={{ on: n === at, held: n === dragging }} style:--at={where} style:--of={hex}
				aria-label="Colour {n + 1} of {ramp.length}" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(where * 100)} aria-valuetext="{hex} at {Math.round(where * 100)}%"
				onfocus={() => (at = n)} onkeydown={(e) => keys(e, n)}
			></span>
		{/each}
	</div>
	<div class="ends"><span>Fades out</span><span>{ramp.length < MOST ? 'Tap the bar to add one' : ''}</span><span>Brightest</span></div>
</div>

<style>
	.bar {
		--tall: 2.5rem;
		position: relative;
		height: var(--tall);
		border-radius: 99px;
		touch-action: none;
		user-select: none;
	}
	.bar span {
		position: absolute;
		top: 50%;
		left: calc(var(--tall) / 2 + (100% - var(--tall)) * var(--at));
		width: 1.5rem;
		height: 1.5rem;
		margin: -0.75rem;
		border-radius: 50%;
		background: var(--of);
		box-shadow: 0 0 0 2.5px #fff, 0 0 0 3.5px rgb(0 0 0 / 0.28);
		cursor: grab;
		outline: none;
		transition: scale 0.3s var(--spring), box-shadow 0.2s;
	}
	.bar .on {
		z-index: 1;
		scale: 1.25;
		box-shadow: 0 0 0 2.5px #fff, 0 0 0 4.5px #000;
	}
	.bar .held {
		scale: 1.5;
		cursor: grabbing;
	}
	.bar span:focus-visible {
		box-shadow: 0 0 0 2.5px #fff, 0 0 0 5px #000, 0 0 0 7px var(--accent);
	}
	.ends {
		display: flex;
		justify-content: space-between;
		padding: 0.5rem 0.625rem 0;
		font: 400 0.75rem/1.35 var(--ui);
		color: var(--hint);
	}
</style>
