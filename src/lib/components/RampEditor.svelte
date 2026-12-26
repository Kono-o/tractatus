<script lang="ts">
	import Dices from '@lucide/svelte/icons/dices';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { untrack } from 'svelte';
	import { hsl, hslOf } from '$lib/light';
	import { FEWEST, MOST, add, chance, move, remove, strip, type Ramp } from '$lib/ramps';
	import { light } from '$lib/stores/light.svelte';
	import { buzz } from '$lib/touch';

	/**
	 * A light, laid out flat: where it dies away at the left, where it is hottest at the right, and the
	 * points its colours come from. They can be dragged, and the one in hand has its colour underneath.
	 */
	let { ramp, onchange }: { ramp: Ramp; onchange: (ramp: Ramp) => void } = $props();

	let bar: HTMLElement;
	const points: HTMLElement[] = $state([]);
	let at = $state(untrack(() => ramp.length - 1));
	const i = $derived(Math.min(at, ramp.length - 1));
	const stop = $derived(ramp[i]);

	/** As it was set. A grey or a black has no hue to be read from it, and would forget the one it had. */
	type Colour = Record<'h' | 's' | 'l', number>;
	let set: Colour | null = null;
	const colour = $derived.by((): Colour => {
		if (set && hsl(set.h, set.s, set.l) === stop.hex) return set;
		const [h, s, l] = hslOf(stop.hex);
		return { h, s, l };
	});
	const SLIDERS = [
		{ of: 'h', name: 'Hue', most: 359, step: 1, tell: (v: number) => `${Math.round(v)} degrees` },
		{ of: 's', name: 'Saturation', most: 1, step: 0.01, tell: (v: number) => `${Math.round(v * 100)}%` },
		{ of: 'l', name: 'Lightness', most: 1, step: 0.01, tell: (v: number) => `${Math.round(v * 100)}%` }
	] as const;
	/** What each of them would make of the colour, all along the way. */
	const track = (of: keyof Colour, most: number) =>
		`linear-gradient(to right, ${Array.from({ length: 13 }, (_, n) => {
			const { h, s, l }: Colour = { ...colour, [of]: (most * n) / 12 };
			return of === 'h' ? hsl(h, Math.max(0.5, s), Math.min(0.72, Math.max(0.4, l))) : hsl(h, s, l);
		}).join(', ')})`;

	const paint = (hex: string) => onchange(ramp.map((one, n) => (n === i ? { ...one, hex } : one)));
	function slide(of: keyof Colour, value: number) {
		set = { ...colour, [of]: value };
		paint(hsl(set.h, set.s, set.l));
	}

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
	function drop() {
		if (ramp.length <= FEWEST) return;
		const next = remove(ramp, i);
		at = Math.max(0, i - 1);
		onchange(next);
		buzz('tick');
		if (points.includes(document.activeElement as HTMLElement)) points[at]?.focus({ preventScroll: true });
	}

	/** Typed or pasted. Taken over as soon as it is one. */
	function type(event: Event & { currentTarget: HTMLInputElement }) {
		const hex = /^#?([0-9a-f]{6})$/i.exec(event.currentTarget.value.trim())?.[1];
		if (hex) paint(`#${hex.toLowerCase()}`);
	}
	function surprise() {
		onchange(chance());
		buzz('tap');
		light.swell();
	}
</script>

<div class="editor">
	<!-- svelte-ignore a11y_no_static_element_interactions -- every point in it is a slider of its own -->
	<div class="bar" bind:this={bar} style:background={strip(ramp)} onpointerdown={press} onpointermove={drag} onpointerup={() => (dragging = -1)} onpointercancel={() => (dragging = -1)}>
		{#each ramp as { at: where, hex }, n (n)}
			<span
				bind:this={points[n]} role="slider" tabindex="0" class={{ on: n === i, held: n === dragging }} style:--at={where} style:--of={hex}
				aria-label="Colour {n + 1} of {ramp.length}" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(where * 100)} aria-valuetext="{hex} at {Math.round(where * 100)}%"
				onfocus={() => (at = n)} onkeydown={(e) => keys(e, n)}
			></span>
		{/each}
	</div>
	<div class="ends"><span>Fades out</span><span>{ramp.length < MOST ? 'Tap the bar to add one' : ''}</span><span>Brightest</span></div>
	{#each SLIDERS as { of, name, most, step, tell } (of)}
		<label style:--track={track(of, most)} style:--of={of === 'h' ? hsl(colour.h, Math.max(0.5, colour.s), 0.56) : stop.hex}>
			<span>{name}</span>
			<input type="range" min="0" max={most} {step} value={colour[of]} aria-valuetext={tell(colour[of])} oninput={(e) => slide(of, Number(e.currentTarget.value))} />
		</label>
	{/each}
	<div class="foot">
		<input class="input" type="text" aria-label="Colour as a hex code" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="7" value={stop.hex} oninput={type} onblur={(e) => (e.currentTarget.value = stop.hex)} />
		<button type="button" class="iconbtn" aria-label="Remove this colour" title="Remove this colour" disabled={ramp.length <= FEWEST} onclick={drop}><Trash2 size={16} /></button>
		<button type="button" class="btn" onclick={surprise}><Dices size={16} />Surprise me</button>
	</div>
</div>

<style>
	.editor {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.375rem;
		padding-top: 0.25rem;
	}
	.bar {
		--tall: 2.5rem;
		position: relative;
		height: var(--tall);
		border-radius: 99px;
		cursor: copy;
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
		padding-inline: 0.625rem;
		margin-bottom: 0.25rem;
		font: 400 0.75rem/1.35 var(--ui);
		color: var(--hint);
	}
	label {
		display: grid;
		grid-template-columns: 5rem minmax(0, 1fr);
		align-items: center;
		gap: 0.75rem;
		min-height: 2.5rem;
		font: 400 0.875rem/1.35 var(--ui);
		color: var(--muted);
	}
	input[type='range'] {
		appearance: none;
		width: 100%;
		height: 2.5rem;
		margin: 0;
		background: linear-gradient(transparent, transparent);
		cursor: pointer;
		outline: none;
		touch-action: pan-y;
	}
	input[type='range']::-webkit-slider-runnable-track {
		height: 0.75rem;
		border-radius: 99px;
		background: var(--track);
	}
	input[type='range']::-moz-range-track {
		height: 0.75rem;
		border-radius: 99px;
		background: var(--track);
	}
	input[type='range']::-webkit-slider-thumb {
		appearance: none;
		width: 1.375rem;
		height: 1.375rem;
		margin-top: -0.3125rem;
		border: 2.5px solid #fff;
		border-radius: 50%;
		background: var(--of);
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.28);
		transition: scale 0.3s var(--spring);
	}
	input[type='range']::-moz-range-thumb {
		box-sizing: border-box;
		width: 1.375rem;
		height: 1.375rem;
		border: 2.5px solid #fff;
		border-radius: 50%;
		background: var(--of);
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.28);
	}
	input[type='range']:active::-webkit-slider-thumb {
		scale: 1.2;
	}
	input[type='range']:focus-visible::-webkit-slider-thumb {
		box-shadow: 0 0 0 2px var(--surf), 0 0 0 4px var(--accent);
	}
	input[type='range']:focus-visible::-moz-range-thumb {
		box-shadow: 0 0 0 2px var(--surf), 0 0 0 4px var(--accent);
	}
	.foot {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		margin-top: 0.5rem;
	}
	.foot .input {
		flex: 0 1 6.5rem;
		min-width: 0;
		min-height: 2.75rem;
		font-variant-numeric: tabular-nums;
	}
	.foot .btn {
		margin-left: auto;
		padding-inline: 1rem;
	}
</style>
