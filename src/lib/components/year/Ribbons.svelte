<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import type { Year } from '$lib/api/schema';
	import { ICONS, icon, legible } from '$lib/poster';
	import cloth from '$lib/textures/cloth.png';
	import { lasting, timeKinds } from '$lib/year';

	/** The time that went into books, essays and writing: a bookmark for each, as long as it took. They hang in a draught. */
	let { y, inks }: { y: Year; /** Colours, or the names of some in the style of the page. */ inks: readonly string[] } = $props();
	const SIGNS: Record<string, keyof typeof ICONS> = { Books: 'books', Essays: 'read', Writing: 'wrote' };
	/** Before there are any, all three are only their ends. */
	const kinds = $derived(timeKinds(y).length ? timeKinds(y) : ['Books', 'Essays', 'Writing'].map((name) => ({ name, min: 0 })));
	const most = $derived(Math.max(1, ...kinds.map(({ min }) => min)));
	/** The square root, or a short one would be only its end. */
	const parts = $derived(kinds.map(({ name, min }, i) => ({ name, sign: SIGNS[name], ...lasting(min), share: 0.36 + 0.64 * Math.sqrt(min / most), ink: inks[i % inks.length] })));

	const drawn: Attachment<HTMLCanvasElement> = (canvas) => {
		const pen = canvas.getContext('2d')!;
		const ribbons = parts;
		const calm = prefersReducedMotion.current;
		const style = getComputedStyle(canvas);
		let [w, h, ratio, frame, began] = [0, 0, 1, 0, 0];
		let seen = true;
		const STEPS = 40;
		const tile = new Image();
		let weave: CanvasPattern | null = null;
		tile.onload = () => {
			weave = pen.createPattern(tile, 'repeat');
			if (calm && w) draw(began);
		};
		tile.src = cloth;
		const draw = (now: number) => {
			began ||= now;
			const t = calm ? 3 : (now - began) / 1000;
			pen.setTransform(ratio, 0, 0, ratio, 0, 0);
			pen.clearRect(0, 0, w, h);
			const lane = w / ribbons.length;
			const wide = Math.min(lane * 0.62, 92);
			ribbons.forEach(({ share, ink }, i) => {
				const down = calm ? 1 : cubicOut(Math.min(1, Math.max(0, (t - 0.15 - i * 0.16) / 1.3)));
				const long = (h - 4) * share * down;
				if (long < 2) return;
				const middle = lane * (i + 0.5);
				/** Further down it is freer to move, and it swings most just after it has come down. */
				const sway = (d: number) => Math.sin(t * 1.15 - d * 3.4 + i * 1.7) * (5 + 9 * Math.exp(-Math.max(0, t - 1) * 1.1)) * d * d + Math.sin(t * 0.63 + i) * 5 * d;
				const breadth = (d: number) => wide * (0.93 + 0.07 * Math.cos(t * 0.9 - d * 4 + i));
				const at = (n: number) => {
					const d = n / STEPS;
					return { y: d * long, x: middle + sway(d * share), half: breadth(d) / 2 };
				};
				const notch = Math.min(wide * 0.36, long * 0.3);
				pen.beginPath();
				for (let n = 0; n <= STEPS; n++) (({ x, y, half }) => pen.lineTo(x - half, y))(at(n));
				const end = at(STEPS);
				pen.lineTo(end.x, end.y - notch);
				for (let n = STEPS; n >= 0; n--) (({ x, y, half }) => pen.lineTo(x + half, y))(at(n));
				pen.closePath();
				pen.fillStyle = ink.startsWith('--') ? style.getPropertyValue(ink) : ink;
				pen.fill();
				if (weave) {
					// It is let down and sways with its ribbon.
					weave.setTransform(new DOMMatrix().translateSelf(end.x, long).scaleSelf(0.5));
					pen.fillStyle = weave;
					pen.fill();
				}
				// Satin: light where it bends towards us, and shade where it bends away.
				pen.save();
				pen.clip();
				const satin = pen.createLinearGradient(0, 0, 0, long);
				for (let n = 0; n <= 12; n++) {
					const bend = Math.sin(t * 1.15 - (n / 12) * share * 5.4 + i * 1.7);
					satin.addColorStop(n / 12, bend > 0 ? `rgba(255,255,255,${(bend * 0.3).toFixed(3)})` : `rgba(0,0,0,${(-bend * 0.17).toFixed(3)})`);
				}
				pen.fillStyle = satin;
				pen.fillRect(0, 0, w, h);
				// It comes from under the board, and is sewn along either side.
				const shade = pen.createLinearGradient(0, 0, 0, 22);
				shade.addColorStop(0, 'rgba(0,0,0,0.36)');
				shade.addColorStop(1, 'rgba(0,0,0,0)');
				pen.fillStyle = shade;
				pen.fillRect(0, 0, w, 22);
				pen.lineWidth = 1.25;
				pen.setLineDash([4.5, 3.5]);
				pen.strokeStyle = 'rgba(255,255,255,0.42)';
				for (const side of [-1, 1]) {
					pen.beginPath();
					for (let n = 0; n <= STEPS; n++) (({ x, y, half }) => pen.lineTo(x + side * (half - 5), y))(at(n));
					pen.stroke();
				}
				pen.restore();
			});
			if (!calm && seen) frame = requestAnimationFrame(draw);
		};
		const watch = new ResizeObserver(([{ contentRect }]) => {
			({ width: w, height: h } = contentRect);
			ratio = Math.min(2, devicePixelRatio || 1);
			[canvas.width, canvas.height] = [Math.round(w * ratio), Math.round(h * ratio)];
			cancelAnimationFrame(frame);
			if (w && h) frame = requestAnimationFrame(draw);
		});
		watch.observe(canvas);
		const near = new IntersectionObserver(([entry]) => {
			cancelAnimationFrame(frame);
			seen = entry.isIntersecting;
			if (seen && w) frame = requestAnimationFrame(draw);
		});
		near.observe(canvas);
		return () => (watch.disconnect(), near.disconnect(), cancelAnimationFrame(frame));
	};
</script>

<div class="ribbons">
	<div class="hung">
		<canvas aria-hidden="true" {@attach drawn}></canvas>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- one of our own drawings -->
		<div class="signs" style:--many={parts.length} aria-hidden="true">{#each parts as { name, sign, ink }, i (name)}<span style:--i={i} style:color={ink.startsWith('--') ? '#fff' : legible(ink)}>{@html icon(sign, 'currentColor')}</span>{/each}</div>
	</div>
	<ul style:--many={parts.length}>{#each parts as { name, n, unit }, i (name)}<li style:--i={i}><b>{n.toLocaleString('en-GB')}</b>{unit}<small>{name}</small></li>{/each}</ul>
</div>

<style>
	.ribbons {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		gap: 1rem;
		max-width: 34rem;
		margin-inline: auto;
	}
	.hung {
		position: relative;
		min-height: 0;
		border-top: 6px solid var(--board, var(--raised));
		border-radius: 3px;
	}
	.signs {
		position: absolute;
		inset: 0.875rem 0 auto;
		display: grid;
		grid-template-columns: repeat(var(--many), minmax(0, 1fr));
		justify-items: center;
	}
	.signs span {
		width: 1.5rem;
		animation: fade-in 0.5s calc(0.9s + var(--i) * 0.16s) backwards;
	}
	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(var(--many), minmax(0, 1fr));
		text-align: center;
	}
	li {
		font: 500 0.875rem/1.3 var(--ui);
		color: var(--muted);
		animation: rise-in 0.6s calc(0.9s + var(--i) * 0.16s) var(--ease) backwards;
	}
	b {
		display: block;
		font: 420 2rem/1 var(--title);
		font-variant-numeric: lining-nums;
		letter-spacing: -0.035em;
		color: var(--ink);
	}
	small {
		display: block;
		margin-top: 0.1875rem;
		font: 560 0.9375rem/1.3 var(--ui);
		color: var(--ink);
	}
</style>
