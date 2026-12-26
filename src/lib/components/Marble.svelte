<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import type { Dye } from '$lib/dye';
	import { marble } from '$lib/marble';
	import { animate, borrow, giveBack, isStill, paintSheet, printSheet, roomForMore } from '$lib/paint';

	/**
	 * Someone's sheet, filling whatever it is put in: petals or silk, out of focus, with a breath of
	 * grain and a faint field of cells. A face and a banner are cut from the same square, and all of them
	 * are at the same moment. Large ones have a canvas of their own; small ones are drawn many at a time.
	 * `dye` is for colours that are not the seed's own.
	 */
	let { seed, dye, large }: { seed: string; dye?: Dye | null; large?: boolean } = $props();
	/** As words, which are the same whenever the colours are. */
	const inks = $derived(dye?.join());
	const wash = $derived(marble(seed, inks?.split(',')).wash);
	let drawn = $state(false);

	const hung: Attachment<HTMLElement> = (frame) => {
		const of = { seed, dye: inks?.split(',') };
		let takeDown: (() => void) | undefined;
		let [width, height] = [0, 0];
		function hang() {
			takeDown?.();
			if ((large ?? Math.min(width, height) >= 52) && !isStill() && roomForMore()) {
				const canvas = frame.appendChild(borrow());
				const stop = animate(frame, 32, () => paintSheet(canvas, of, width, height) && (drawn = true));
				takeDown = () => (stop(), giveBack(canvas));
				return;
			}
			const canvas = frame.appendChild(document.createElement('canvas'));
			canvas.className = 'small';
			let bare = true;
			const done = () => ((bare = false), (drawn = true));
			const stop = animate(frame, 66, () => printSheet({ canvas, ...of, width, height, done, bare }), true);
			takeDown = () => (stop(), canvas.remove());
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
	/* By itself in the graphics card, so that nothing around it has to be drawn again with it. */
	.sheet :global(.small) {
		will-change: transform;
	}
	/* Nothing of the stand-in is left to show at the edge of a round frame. */
	.drawn {
		background: none !important;
	}
</style>
