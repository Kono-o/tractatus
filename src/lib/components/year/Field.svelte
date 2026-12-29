<script lang="ts">
	import { browser } from '$app/environment';
	import type { Attachment } from 'svelte/attachments';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';

	/**
	 * As many marks as there are of something, so that a number can be seen at once: in rows, or in the
	 * order of the seeds in a sunflower. Each part has a colour, given as `ink`, or by its name as `hue`.
	 */
	let { parts, as = 'rows', hole = 0, lasts = 1900, from = 'start' }: {
		parts: { n: number; hue?: string; ink?: string; shape?: 'heart' | 'word' }[]; as?: 'rows' | 'seeds';
		/** How much of the middle is left free, as a share of the shorter side. */
		hole?: number;
		lasts?: number;
		/** Where the rows begin when they do not fill the place. */
		from?: 'start' | 'middle';
	} = $props();
	const all = $derived(parts.reduce((sum, { n }) => sum + n, 0));

	interface Mark { x: number; y: number; s: number }
	function rows(w: number, h: number): Mark[] {
		let side = Math.min(52, Math.sqrt((w * h) / all));
		while (Math.floor(w / side) * Math.floor(h / side) < all) side *= 0.985;
		const across = Math.floor(w / side);
		side = Math.min(w / across, h / Math.ceil(all / across), 52);
		const left = from === 'middle' ? (w - Math.min(across, all) * side) / 2 : 0;
		return Array.from({ length: all }, (_, i) => ({ x: left + ((i % across) + 0.5) * side, y: (Math.floor(i / across) + 0.5) * side, s: side * 0.8 }));
	}
	function seeds(w: number, h: number): Mark[] {
		const reach = Math.min(w, h) / 2;
		const inner = hole * reach;
		// Few of them stay near the middle instead of being strewn about.
		const outer = Math.min(reach * 0.97, Math.sqrt(inner ** 2 + all * (all < 40 ? 40 : 26) ** 2 * 0.34));
		const step = Math.sqrt((outer ** 2 - inner ** 2) / Math.max(1, all));
		return Array.from({ length: all }, (_, i) => {
			const r = Math.sqrt(inner ** 2 + (i + 0.7) * step ** 2);
			const angle = i * 2.399963;
			return { x: w / 2 + Math.cos(angle) * r, y: h / 2 + Math.sin(angle) * r, s: Math.min(all < 40 ? 38 : 24, step * 1.22) * (0.72 + 0.28 * (r / outer)) };
		});
	}

	const HEART = browser ? new Path2D('M0 9.4C-6.6 4.6-10.4.9-10.4-3.4-10.4-6.7-7.9-9-5-9-2.9-9-1-7.9 0-6 1-7.9 2.900-9 5-9 7.900-9 10.400-6.700 10.400-3.400 10.400.9 6.600 4.600 0 9.400Z') : null!;
	const WORD = browser ? new Path2D('M-6-9H6a4.5 4.5 0 0 1 4.5 4.5V1A4.5 4.5 0 0 1 6 5.5H-.5L-6 10V5.5a4.5 4.5 0 0 1-4.5-4.5V-4.5A4.5 4.5 0 0 1-6-9Z') : null!;

	const drawn: Attachment<HTMLCanvasElement> = (canvas) => {
		const pen = canvas.getContext('2d')!;
		const style = getComputedStyle(canvas);
		const inks = parts.flatMap(({ n, hue, ink }) => Array<string>(n).fill(ink ?? style.getPropertyValue(`--${hue}`)));
		const shapes = parts.flatMap(({ n, shape }) => Array<string | undefined>(n).fill(shape));
		let marks: Mark[] = [];
		let began = 0;
		let frame = 0;
		const draw = (now: number) => {
			began ||= now;
			const gone = prefersReducedMotion.current ? 1 : Math.min(1, (now - began) / lasts);
			const [w, h] = [canvas.width, canvas.height];
			pen.clearRect(0, 0, w, h);
			const ratio = devicePixelRatio || 1;
			pen.setTransform(ratio, 0, 0, ratio, 0, 0);
			marks.forEach(({ x, y, s }, i) => {
				// They do not all come at once, nor one by one.
				const own = Math.min(1, Math.max(0, (gone * 1.35 - (i / all) * 1) / 0.35));
				if (!own) return;
				const size = s * cubicOut(own);
				pen.fillStyle = inks[i];
				pen.globalAlpha = own;
				pen.beginPath();
				if (shapes[i]) {
					// Both are drawn on 24 by 24.
					pen.save();
					pen.translate(x, y);
					pen.scale(size / 22, size / 22);
					const shape = shapes[i] === 'heart' ? HEART : WORD;
					// Large enough, they are stickers with a white edge.
					if (size > 17) {
						pen.lineJoin = 'round';
						pen.lineWidth = 3.6;
						pen.strokeStyle = '#fbfaff';
						pen.shadowColor = 'rgba(0,0,0,0.32)';
						pen.shadowBlur = 6 * ratio;
						pen.shadowOffsetY = 2 * ratio;
						pen.stroke(shape);
						pen.shadowColor = 'transparent';
					}
					pen.fill(shape);
					pen.restore();
					return;
				}
				if (as === 'rows') pen.roundRect(x - size / 2, y - size / 2, size, size, size * 0.24);
				else pen.arc(x, y, size / 2, 0, Math.PI * 2);
				pen.fill();
			});
			pen.setTransform(1, 0, 0, 1, 0, 0);
			if (gone < 1) frame = requestAnimationFrame(draw);
		};
		const watch = new ResizeObserver(([{ contentRect: { width, height } }]) => {
			if (!width || !height || !all) return;
			const ratio = devicePixelRatio || 1;
			canvas.width = Math.round(width * ratio);
			canvas.height = Math.round(height * ratio);
			marks = (as === 'rows' ? rows : seeds)(width, height);
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(draw);
		});
		watch.observe(canvas);
		return () => (watch.disconnect(), cancelAnimationFrame(frame));
	};
</script>

<canvas aria-hidden="true" {@attach drawn}></canvas>

<style>
	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
