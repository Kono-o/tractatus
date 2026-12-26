<script lang="ts">
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';

	/**
	 * Something being fetched, as the field of small cells it is made of. Each lights up as its part
	 * arrives, from the bottom up and a little out of order. When all are there a ring runs through them.
	 */
	let { done }: { done: number } = $props();

	/** From one cell to the next, how wide each is, and how far they keep from whatever stands in the middle. */
	const [STEP, SIDE, CLEAR] = [9, 4.5, 62];

	interface Cell { x: number; y: number; /** Which share of the whole it stands for. */ at: number; dim: number; far: number; luck: number; lit: number }
	let canvas: HTMLCanvasElement;
	let wake = () => {};

	onMount(() => {
		const ctx = canvas.getContext('2d')!;
		let cells: Cell[] = [];
		let [frame, whole, last, width, height] = [0, 0, 0, 0, 0];

		function lay() {
			const scale = Math.min(2, devicePixelRatio || 1);
			[width, height] = [canvas.clientWidth, canvas.clientHeight];
			[canvas.width, canvas.height] = [Math.round(width * scale), Math.round(height * scale)];
			ctx.setTransform(scale, 0, 0, scale, 0, 0);
			const [across, down] = [Math.floor((width - 14) / STEP), Math.floor((height - 14) / STEP)];
			const [left, top] = [(width - across * STEP + STEP - SIDE) / 2, (height - down * STEP + STEP - SIDE) / 2];
			cells = Array.from({ length: across * down }, (_, i) => {
				const [x, y] = [left + (i % across) * STEP, top + Math.floor(i / across) * STEP];
				const far = Math.hypot(x - width / 2, (y - height / 2) * 1.25);
				const luck = Math.random();
				return { x, y, far, luck, at: (1 - y / height) * 0.72 + luck * 0.28, dim: Math.min(1, Math.max(0, (far - CLEAR) / 34)), lit: -1 };
			});
			// By rank, so that half of the file is half of the cells.
			[...cells].sort((a, b) => a.at - b.at).forEach((cell, i) => (cell.at = (i + 1) / cells.length));
			// What was already here has no reason to flash.
			for (const cell of cells) if (cell.at <= done) cell.lit = 0;
		}

		function draw(now: number) {
			frame = 0;
			if (now - last < 30) return void (frame = requestAnimationFrame(draw));
			last = now;
			const calm = prefersReducedMotion.current;
			ctx.clearRect(0, 0, width, height);
			ctx.fillStyle = '#fff';
			if (done >= 1 && !whole) whole = now;
			if (done < 1) whole = 0;
			const ring = whole ? ((now - whole) / 900) * Math.hypot(width, height) * 0.62 : 0;
			let moving = done < 1 || (whole && now - whole < 1600);
			for (const cell of cells) {
				const here = cell.at <= done;
				if (here && cell.lit < 0) cell.lit = now;
				if (!here) cell.lit = -1;
				const age = now - cell.lit;
				let light = 0.075;
				if (here) {
					const wave = calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 620 - cell.x / 38 + cell.y / 30 + cell.luck);
					light = 0.26 + 0.14 * wave + (calm ? 0 : 0.62 * Math.exp(-age / 260));
					if (age < 1200) moving = true;
				}
				if (whole && !calm) light = Math.max(light * Math.max(0.35, 1 - (now - whole) / 1600), 0.8 * Math.exp(-(((cell.far - ring) / 26) ** 2)));
				ctx.globalAlpha = Math.min(1, light) * cell.dim;
				const grown = here && !calm ? SIDE + 2.4 * Math.exp(-age / 170) : SIDE;
				ctx.beginPath();
				ctx.roundRect(cell.x - (grown - SIDE) / 2, cell.y - (grown - SIDE) / 2, grown, grown, grown * 0.34);
				ctx.fill();
			}
			if (moving && !calm) frame = requestAnimationFrame(draw);
		}

		wake = () => (frame ||= requestAnimationFrame(draw));
		const sizes = new ResizeObserver(() => (lay(), wake()));
		sizes.observe(canvas);
		return () => {
			sizes.disconnect();
			cancelAnimationFrame(frame);
		};
	});
	$effect(() => {
		void done;
		wake();
	});
</script>

<canvas bind:this={canvas}></canvas>

<style>
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
</style>
