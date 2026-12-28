<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { prefersReducedMotion } from 'svelte/motion';

	/** Bits of the reader's own paper, thrown up once. They turn as they fall, and are gone before they are in the way. */
	let { inks, delay = 0, many = 90, from = 0.5 }: { inks: string[]; delay?: number; many?: number; /** How far down they start, as a share of the height. */ from?: number } = $props();

	const thrown: Attachment<HTMLCanvasElement> = (canvas) => {
		if (prefersReducedMotion.current) return;
		const pen = canvas.getContext('2d')!;
		const ratio = Math.min(2, devicePixelRatio || 1);
		const { clientWidth: w, clientHeight: h } = canvas;
		[canvas.width, canvas.height] = [w * ratio, h * ratio];
		const force = Math.sqrt(h) * 34;
		const bits = Array.from({ length: many }, (_, i) => {
			const side = i % 2 ? 1 : -1;
			const angle = (-90 + side * (6 + Math.random() * 44)) * (Math.PI / 180);
			const speed = force * (0.45 + Math.random() * 0.75);
			return {
				x: w / 2 + side * w * 0.08 * Math.random(), y: h * from, vx: Math.cos(angle) * speed * 0.8, vy: Math.sin(angle) * speed,
				// Most are strips, as a bookmark is, and some are squares.
				long: i % 3 ? 9 + Math.random() * 9 : 6, wide: i % 3 ? 4 : 6, ink: inks[i % inks.length], turn: Math.random() * 6.3, spin: (Math.random() - 0.5) * 9, flip: Math.random() * 6.3, flips: 4 + Math.random() * 7
			};
		});
		let frame = 0;
		let last = 0;
		let began = 0;
		const draw = (now: number) => {
			began ||= now;
			const dt = Math.min(0.04, (now - (last || now)) / 1000);
			last = now;
			const age = (now - began) / 1000;
			pen.setTransform(1, 0, 0, 1, 0, 0);
			pen.clearRect(0, 0, canvas.width, canvas.height);
			pen.globalAlpha = Math.max(0, Math.min(1, (4.2 - age) / 1.2));
			let left = 0;
			for (const bit of bits) {
				const drag = 1 - 1.5 * dt;
				bit.vx *= drag;
				bit.vy = bit.vy * drag + h * 0.62 * dt;
				bit.x += (bit.vx + Math.sin(bit.flip * 0.7) * 26) * dt;
				bit.y += bit.vy * dt;
				bit.turn += bit.spin * dt;
				bit.flip += bit.flips * dt;
				if (bit.y > h + 20) continue;
				left++;
				const [sin, cos] = [Math.sin(bit.turn), Math.cos(bit.turn)];
				const thin = Math.cos(bit.flip);
				pen.setTransform(cos * ratio, sin * ratio, -sin * thin * ratio, cos * thin * ratio, bit.x * ratio, bit.y * ratio);
				pen.fillStyle = bit.ink;
				pen.fillRect(-bit.long / 2, -bit.wide / 2, bit.long, bit.wide);
			}
			if (left && age < 4.2) frame = requestAnimationFrame(draw);
			else pen.clearRect(-9e3, -9e3, 9e4, 9e4);
		};
		const timer = setTimeout(() => (frame = requestAnimationFrame(draw)), delay);
		return () => (clearTimeout(timer), cancelAnimationFrame(frame));
	};
</script>

<canvas aria-hidden="true" {@attach thrown}></canvas>

<style>
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
