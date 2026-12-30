<script lang="ts">
	import { hsl, hslOf } from '$lib/light';

	/** Any colour there is: how strong and how bright on the square, which one on the bar, or typed. */
	let { hex, onchange }: { hex: string; onchange: (hex: string) => void } = $props();

	type Hsv = Record<'h' | 's' | 'v', number>;
	const toHex = ({ h, s, v }: Hsv) => {
		const l = v * (1 - s / 2);
		return hsl(h, l > 0 && l < 1 ? (v - l) / Math.min(l, 1 - l) : 0, l);
	};
	function fromHex(from: string): Hsv {
		const [h, sat, l] = hslOf(from);
		const v = l + sat * Math.min(l, 1 - l);
		return { h, s: v ? 2 * (1 - l / v) : 0, v };
	}
	/** As it was set. A grey or a black has no hue to be read from it, and would forget the one it had. */
	let set: Hsv | null = null;
	const colour = $derived.by(() => (set && toHex(set) === hex ? set : fromHex(hex)));

	function put(part: Partial<Hsv>) {
		set = { ...colour, ...part };
		onchange(toHex(set));
	}
	const within = (n: number) => Math.min(1, Math.max(0, n));
	let held = $state(false);
	function reach(event: PointerEvent & { currentTarget: HTMLElement }) {
		const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
		put({ s: within((event.clientX - left) / width), v: within(1 - (event.clientY - top) / height) });
	}
	function keys(event: KeyboardEvent) {
		const by = { ArrowRight: { s: 0.03 }, ArrowLeft: { s: -0.03 }, ArrowUp: { v: 0.03 }, ArrowDown: { v: -0.03 } }[event.key] as Partial<Hsv> | undefined;
		if (!by) return;
		event.preventDefault();
		put({ s: within(colour.s + (by.s ?? 0)), v: within(colour.v + (by.v ?? 0)) });
	}
	/** Typed or pasted. Taken over as soon as it is one. */
	function type(event: Event & { currentTarget: HTMLInputElement }) {
		const found = /^#?([0-9a-f]{6})$/i.exec(event.currentTarget.value.trim())?.[1];
		if (found) onchange(`#${found.toLowerCase()}`);
	}
	const percent = (n: number) => `${Math.round(n * 100)}%`;
</script>

<div class="picker" style:--of={hex} style:--pure={hsl(colour.h, 1, 0.5)}>
	<div
		class={['square', { held }]} role="slider" tabindex="0" aria-label="Strength and brightness" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(colour.s * 100)} aria-valuetext="{percent(colour.s)} strong, {percent(colour.v)} bright"
		onpointerdown={(e) => {
			if (e.button) return;
			e.currentTarget.setPointerCapture(e.pointerId);
			held = true;
			reach(e);
		}}
		onpointermove={(e) => held && reach(e)} onpointerup={() => (held = false)} onpointercancel={() => (held = false)} onkeydown={keys}
	><i style:left="clamp(0.75rem, {percent(colour.s)}, 100% - 0.75rem)" style:top="clamp(0.75rem, {percent(1 - colour.v)}, 100% - 0.75rem)"></i></div>
	<div class="line">
		<input class="hue" type="range" min="0" max="359" step="1" aria-label="Hue" value={Math.round(colour.h)} oninput={(e) => put({ h: Number(e.currentTarget.value), ...(colour.s < 0.02 && { s: 0.6 }), ...(colour.v < 0.05 && { v: 0.6 }) })} />
		<input class="input" type="text" aria-label="Colour as a hex code" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="7" value={hex} oninput={type} onblur={(e) => (e.currentTarget.value = hex)} />
	</div>
</div>

<style>
	.picker {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.75rem;
	}
	.square {
		position: relative;
		height: 7.5rem;
		border-radius: 1rem;
		background: linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, var(--pure));
		cursor: crosshair;
		touch-action: none;
		outline: none;
	}
	.square:focus-visible {
		box-shadow: 0 0 0 2px var(--card), 0 0 0 4px var(--accent);
	}
	i {
		position: absolute;
		width: 1rem;
		height: 1rem;
		margin: -0.5rem;
		border-radius: 50%;
		background: var(--of);
		box-shadow: 0 0 0 3px #fff, 0 0 0 4px rgb(0 0 0 / 0.3);
		pointer-events: none;
		transition: scale 0.25s var(--spring);
	}
	.held i {
		scale: 1.3;
	}
	.line {
		display: flex;
		align-items: center;
		gap: 0.875rem;
	}
	.hue {
		appearance: none;
		flex: 1;
		min-width: 0;
		height: 2.5rem;
		margin: 0;
		background: none;
		cursor: pointer;
		outline: none;
		touch-action: pan-y;
	}
	.hue::-webkit-slider-runnable-track {
		height: 0.75rem;
		border-radius: 99px;
		background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
	}
	.hue::-moz-range-track {
		height: 0.75rem;
		border-radius: 99px;
		background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
	}
	.hue::-webkit-slider-thumb {
		appearance: none;
		width: 1.625rem;
		height: 1.625rem;
		margin-top: -0.4375rem;
		border: 3px solid #fff;
		border-radius: 50%;
		background: var(--pure);
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.3);
	}
	.hue::-moz-range-thumb {
		box-sizing: border-box;
		width: 1.625rem;
		height: 1.625rem;
		border: 3px solid #fff;
		border-radius: 50%;
		background: var(--pure);
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.3);
	}
	.hue:focus-visible::-webkit-slider-thumb {
		box-shadow: 0 0 0 2px var(--card), 0 0 0 4px var(--accent);
	}
	.hue:focus-visible::-moz-range-thumb {
		box-shadow: 0 0 0 2px var(--card), 0 0 0 4px var(--accent);
	}
	.input {
		flex: none;
		width: 6.5rem;
		min-height: 2.75rem;
		font-variant-numeric: tabular-nums;
	}
</style>
