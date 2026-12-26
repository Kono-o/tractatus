<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { marble } from '$lib/marble';
	import { animate, borrow, giveBack, isStill, paintSheet, printSheet, roomForMore } from '$lib/paint';

	/**
	 * Someone's sheet, filling whatever it is put in: petals or silk, out of focus, with a breath of
	 * grain and a faint field of cells. `ratio` is width over height; `across` is how many cells that
	 * height holds, fewer the smaller it is shown. Large ones move; the small ones in a list keep still.
	 */
	let { seed, ratio = 1, across = 18, alive }: { seed: string; ratio?: number; across?: number; alive?: boolean } = $props();
	const wash = $derived(marble(seed, { ratio }).wash);
	let drawn = $state(false);

	const hung: Attachment<HTMLElement> = (frame) => {
		const sheet = { seed, ratio, across };
		const moving = alive;
		const still = isStill();
		let takeDown: (() => void) | undefined;
		let [width, height] = [0, 0];
		function hang() {
			takeDown?.();
			if (still || !(moving ?? Math.min(width, height) >= 52) || !roomForMore()) {
				const print = frame.appendChild(document.createElement('canvas'));
				takeDown = () => print.remove();
				return printSheet(print, sheet, width, height, () => (drawn = true));
			}
			const canvas = frame.appendChild(borrow());
			let time = 0;
			const stop = animate(frame, width * height < 4000 ? 70 : 32, (passed) => {
				time += passed;
				if (paintSheet(canvas, sheet, width, height, time)) drawn = true;
			});
			takeDown = () => {
				stop();
				giveBack(canvas);
			};
		}
		const sizing = new ResizeObserver(([{ contentRect: box }]) => {
			const [w, h] = [Math.round(box.width), Math.round(box.height)];
			if (!w || !h || (w === width && h === height)) return;
			[width, height] = [w, h];
			hang();
		});
		sizing.observe(frame);
		return () => {
			sizing.disconnect();
			takeDown?.();
		};
	};
</script>

<span class={['sheet', { drawn }]} aria-hidden="true" style:background={wash} {@attach hung}></span>

<style>
	.sheet {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		overflow: hidden;
	}
	.sheet :global(canvas) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	/* Nothing of the stand-in is left to show at the edge of a round frame. */
	.drawn {
		background: none !important;
	}
</style>
