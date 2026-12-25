<script lang="ts">
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MOODS, channels, fromCover, type Lit } from '$lib/light';
	import { light } from '$lib/stores/light.svelte';
	import { theme } from '$lib/stores/theme.svelte';

	/**
	 * A slow light at the edge of whatever it is put in. It is drawn very small and stretched, since
	 * nothing in it is sharp, and the grain laid over it hides the bands that would leave.
	 */
	let { lit, from = 'top', busy = false }: { lit: Lit; from?: 'top' | 'bottom'; busy?: boolean } = $props();

	let canvas = $state<HTMLCanvasElement>();
	let drawn = $state(false);
	let read = $state.raw<{ cover: string; mood: Lit['mood'] } | null>(null);
	const mood = $derived(read && read.cover === lit.cover ? read.mood : lit.mood);

	$effect(() => {
		const cover = lit.cover;
		if (!cover) return;
		let wanted = true;
		void fromCover(cover).then((found) => wanted && found && (read = { cover, mood: found }));
		return () => (wanted = false);
	});

	const VERTEX = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
	const FRAGMENT = `precision highp float;
varying vec2 v;
uniform float time, wide, strength;
uniform vec3 page, c[5];
float drift(float x, float t) { return sin(x * 2.1 + t * .23) * .5 + sin(x * 3.7 - t * .17 + 1.3) * .3 + sin(x * 6.1 + t * .11 + 4.) * .13; }
void main() {
	float y = 1. - v.y;
	// Lies along the edge like a horizon, highest where the source is, which wanders.
	float source = mix(.62, .74, wide) + .1 * sin(time * .09);
	float x = (v.x - source) * mix(1.15, 1.75, wide);
	float reach = .16 + .62 * exp(-x * x * 1.6) + .13 * drift(v.x * mix(1., 1.6, wide) + y * .7, time);
	float heat = clamp(1. - y / max(reach, .08), 0., 1.);
	// Coldest far from the source, so the colours lie across the page and not in plain stripes.
	heat *= .6 + .4 * exp(-x * x * 2.2) + .07 * drift(v.x * 1.3 - y + 9., time * 1.3);
	vec3 col = mix(c[0], c[1], smoothstep(.12, .4, heat));
	col = mix(col, c[2], smoothstep(.34, .6, heat));
	col = mix(col, c[3], smoothstep(.56, .8, heat));
	col = mix(col, c[4], smoothstep(.76, 1., heat));
	float a = smoothstep(0., .5, heat) * strength;
	// Past full strength, which only a swell reaches, it shines.
	col *= max(1., a);
	gl_FragColor = vec4(mix(page, col, min(a, 1.)), 1.);
}`;

	/** What the light is heading for; each frame goes some of the way. */
	const goal = $derived([...channels(mood, theme.light), ...(theme.light ? [251, 250, 247] : [0, 0, 0]).map((v) => v / 255), lit.strength * (theme.light ? 1 : 0.85)]);

	let target = channels(MOODS.night, false).concat(0, 0, 0, 0);
	let refresh: (() => void) | undefined;
	$effect(() => {
		target = goal;
		refresh?.();
	});

	onMount(() => {
		const gl = canvas!.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
		// Without it, the plain gradient underneath stays.
		if (!gl) return;
		const program = gl.createProgram()!;
		for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
			const shader = gl.createShader(type)!;
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			gl.attachShader(program, shader);
		}
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
		gl.useProgram(program);
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
		const corner = gl.getAttribLocation(program, 'p');
		gl.enableVertexAttribArray(corner);
		gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
		const at = Object.fromEntries(['time', 'wide', 'strength', 'page', 'c'].map((name) => [name, gl.getUniformLocation(program, name)]));

		let now = target.slice();
		let time = Math.random() * 200;
		let energy = 0;
		let seen = light.swells;
		let last = 0;
		let frame = 0;
		let visible = true;

		function draw() {
			gl!.uniform1f(at.time, time);
			gl!.uniform3fv(at.c, now.slice(0, 15));
			gl!.uniform3fv(at.page, now.slice(15, 18));
			gl!.uniform1f(at.strength, Math.min(1.5, now[18] * (1 + energy * 0.5)));
			gl!.drawArrays(gl!.TRIANGLES, 0, 3);
			drawn = true;
		}
		function size() {
			const { clientWidth: w, clientHeight: h } = canvas!;
			if (!w || !h) return;
			canvas!.width = 160;
			canvas!.height = Math.max(24, Math.min(160, Math.round((160 * h) / w)));
			gl!.viewport(0, 0, canvas!.width, canvas!.height);
			gl!.uniform1f(at.wide, Math.max(0, Math.min(1, (w - 390) / 700)));
			draw();
		}
		function step(at: number) {
			frame = requestAnimationFrame(step);
			// Half the frames are plenty for something this slow, and a quarter when it is only drifting.
			const settled = energy < 0.02 && light.swells === seen && !busy && now.every((v, i) => Math.abs(v - target[i]) < 0.01);
			if (at - last < (settled ? 60 : 30)) return;
			// The theme is known by the first frame, and there is nothing to come from yet.
			if (!last) now = target.slice();
			const passed = Math.min(0.1, (at - last) / 1000);
			last = at;
			if (light.swells !== seen) {
				seen = light.swells;
				swelling = 1;
			}
			swelling = Math.max(0, swelling - passed / 1.6);
			const wanted = Math.max(swelling > 0 ? 1 : 0, busy ? 0.45 : 0);
			energy += (wanted - energy) * (1 - Math.exp(-passed * (wanted > energy ? 3.5 : 1.1)));
			time += passed * (1 + energy * 5);
			const share = 1 - Math.exp(-passed * 2.6);
			// The page's own colour keeps up with the page, or the light would end in a line.
			const quick = 1 - Math.exp(-passed * 14);
			now = now.map((v, i) => (Math.abs(target[i] - v) < 0.002 ? target[i] : v + (target[i] - v) * (i > 14 && i < 18 ? quick : share)));
			draw();
		}
		let swelling = 0;
		function run() {
			cancelAnimationFrame(frame);
			if (!visible || document.hidden) return;
			if (!prefersReducedMotion.current) frame = requestAnimationFrame(step);
		}
		const resizing = new ResizeObserver(size);
		resizing.observe(canvas!);
		const watching = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			run();
		});
		watching.observe(canvas!);
		document.addEventListener('visibilitychange', run);
		// Held still, it only changes when its colours do.
		refresh = () => {
			if (!prefersReducedMotion.current) return;
			now = target.slice();
			draw();
		};
		return () => {
			cancelAnimationFrame(frame);
			resizing.disconnect();
			watching.disconnect();
			document.removeEventListener('visibilitychange', run);
			refresh = undefined;
			gl.getExtension('WEBGL_lose_context')?.loseContext();
		};
	});
</script>

<div class={['light', from]} aria-hidden="true" style:--a={mood[1]} style:--b={mood[3]} style:--c={mood[4]} style:--strength={lit.strength}>
	<canvas bind:this={canvas} class={{ drawn }}></canvas>
</div>

<style>
	.light {
		position: absolute;
		inset: 0 0 auto;
		z-index: -1;
		height: clamp(17rem, 50vh, 30rem);
		overflow: hidden;
		isolation: isolate;
		pointer-events: none;
		/* Under the grain from the start: over nothing at all it would be plain grey. */
		background: var(--bg);
	}
	.bottom {
		inset: auto 0 0;
		scale: 1 -1;
	}
	/* What stands in until the first frame, and for good where there is no WebGL. */
	.light::before {
		content: '';
		position: absolute;
		inset: 0;
		opacity: calc(var(--strength) * 0.4);
		background: radial-gradient(70% 85% at 68% 0, var(--c), color-mix(in srgb, var(--b) 60%, transparent) 25%, color-mix(in srgb, var(--a) 40%, transparent) 60%, transparent);
	}
	canvas {
		position: absolute;
		width: 100%;
		height: 100%;
		opacity: 0;
		transition: opacity 1.2s ease-out;
	}
	.drawn {
		opacity: 1;
	}
	.light::after {
		content: '';
		position: absolute;
		inset: 0;
		background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.4' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='2 0 0 0 -.5 2 0 0 0 -.5 2 0 0 0 -.5 0 0 0 0 1'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E");
		mix-blend-mode: overlay;
		/* It darkens paper a little, which must not end in a line. */
		mask: linear-gradient(#000 50%, transparent);
		opacity: 0.22;
	}
</style>
