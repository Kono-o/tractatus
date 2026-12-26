/**
 * The picture under the words of a link preview: the site's light, and things standing in it. It is
 * worked out dot by dot, because nothing that draws SVG on a server knows perspective.
 */
import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';
import { channels, type Mood } from '$lib/light';

/** In dots, and always a multiple of 30, which the steps below divide. */
export interface Size {
	width: number;
	height: number;
}
export const WIDE: Size = { width: 1200, height: 630 };
/** For sending the picture itself, to where a wide one would be lost. */
export const SQUARE: Size = { width: 1080, height: 1080 };

export interface Pixels {
	width: number;
	height: number;
	data: Uint8Array;
}

/** Something flat, or as thick as a book, with a picture on its front. Sizes and places are in dots. */
export interface Solid {
	face: Pixels;
	/** Where its middle is. */
	x: number;
	y: number;
	height: number;
	/** Defaults to the shape of the face. */
	width?: number;
	depth?: number;
	/** In degrees: round its spine, towards the viewer, and on the page. */
	turn?: number;
	tip?: number;
	lean?: number;
}

export interface Scene {
	mood: Mood;
	/** Where along the top the light comes from, 0 to 1, and how far down it falls. */
	source?: number;
	fall?: number;
	/** Any number: which moment of the drifting light this is. */
	moment?: number;
	solids?: Solid[];
	size?: Size;
}

const render = (svg: string) => new Resvg(svg, { font: { loadSystemFonts: false } }).render();
export const raster = (svg: string): Pixels => {
	const { width, height, pixels } = render(svg);
	return { width, height, data: pixels };
};
export const rasterPng = (svg: string): Buffer => render(svg).asPng();

/** From nothing at one number to everything at the other. */
const smooth = (from: number, to: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
	return t * t * (3 - 2 * t);
};

/**
 * How bright each step may be. Behind a page it is a fraction of this, since whole columns of small
 * words lie on it. With this much light the colours can also be softer and still not look like mud.
 */
const GLOW = [0.022, 0.085, 0.2, 0.32, 0.42];
const SOFT = [0.55, 0.8];

/** One moment of the light in Light.svelte. Drawn small and stretched, since nothing in it is sharp. */
function light({ mood, source = 0.78, fall = 1, moment = 0 }: Scene, { width, height }: Size): Uint8Array {
	// Mixed as light and not as numbers, or two bright colours are dark between them.
	const c = channels(mood, false, GLOW, SOFT).map((v) => v ** 2.2);
	const drift = (x: number, t: number) => Math.sin(x * 2.1 + t * 0.23) * 0.5 + Math.sin(x * 3.7 - t * 0.17 + 1.3) * 0.3 + Math.sin(x * 6.1 + t * 0.11 + 4) * 0.13;
	const STEP = 6;
	const [w, h] = [width / STEP + 1, height / STEP + 1];
	const small = new Float32Array(w * h * 3);
	for (let j = 0; j < h; j++)
		for (let i = 0; i < w; i++) {
			const [across, y] = [i / (w - 1), j / (h - 1)];
			const x = (across - source) * 1.55;
			const reach = (0.12 + 0.98 * Math.exp(-x * x * 1.5) + 0.13 * drift(across * 1.6 + y * 0.7, moment)) * fall;
			let heat = Math.min(1, Math.max(0, 1 - y / Math.max(reach, 0.08)));
			heat *= 0.6 + 0.4 * Math.exp(-x * x * 2.2) + 0.07 * drift(across * 1.3 - y + 9, moment * 1.3);
			const alpha = smooth(0, 0.55, heat);
			const steps = [smooth(0.12, 0.4, heat), smooth(0.34, 0.6, heat), smooth(0.56, 0.8, heat), smooth(0.76, 1, heat)];
			for (let n = 0; n < 3; n++) {
				let v = c[n];
				steps.forEach((s, k) => (v += (c[(k + 1) * 3 + n] - v) * s));
				small[(j * w + i) * 3 + n] = v ** (1 / 2.2) * 255 * alpha;
			}
		}
	const out = new Uint8Array(width * height * 3);
	let grain = 1;
	for (let y = 0, at = 0; y < height; y++) {
		const j = Math.floor(y / STEP);
		const v = y / STEP - j;
		for (let x = 0; x < width; x++) {
			const i = Math.floor(x / STEP);
			const u = x / STEP - i;
			const a = (j * w + i) * 3;
			// A little noise, or the slow steps between dark colours show as bands.
			grain = Math.imul(grain, 1664525) + 1013904223;
			const noise = ((grain >>> 16) / 65536 - 0.5) * 2.4;
			for (let n = 0; n < 3; n++, at++) {
				const top = small[a + n] * (1 - u) + small[a + 3 + n] * u;
				const bottom = small[a + w * 3 + n] * (1 - u) + small[a + w * 3 + 3 + n] * u;
				const value = top * (1 - v) + bottom * v;
				out[at] = value < 0.5 ? 0 : Math.min(255, Math.max(0, value + noise));
			}
		}
	}
	return out;
}

type Point = [number, number];
type Matrix = number[];

/** Takes a place on the card to a place on a face, both from 0 to 1. */
function onto([a, b, c, d]: Point[]): Matrix {
	const [sx, sy] = [a[0] - b[0] + c[0] - d[0], a[1] - b[1] + c[1] - d[1]];
	const [x1, y1, x2, y2] = [b[0] - c[0], b[1] - c[1], d[0] - c[0], d[1] - c[1]];
	const whole = x1 * y2 - x2 * y1;
	const [g, h] = [(sx * y2 - x2 * sy) / whole, (x1 * sy - sx * y1) / whole];
	const m = [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1], g, h, 1];
	return [
		m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4],
		m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5],
		m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]
	];
}

function sample({ width, height, data }: Pixels, u: number, v: number, into: number[]) {
	const [x, y] = [Math.min(width - 1.001, Math.max(0, u * width - 0.5)), Math.min(height - 1.001, Math.max(0, v * height - 0.5))];
	const [i, j] = [Math.floor(x), Math.floor(y)];
	const [fx, fy] = [x - i, y - j];
	const at = (j * width + i) * 4;
	for (let n = 0; n < 3; n++)
		into[n] = (data[at + n] * (1 - fx) + data[at + 4 + n] * fx) * (1 - fy) + (data[at + width * 4 + n] * (1 - fx) + data[at + width * 4 + 4 + n] * fx) * fy;
}

const bump = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));
const EYE = 2100;

/** Lays a thing and its shadow on the canvas. */
function stand(canvas: Uint8Array, size: Size, { face, x, y, height: h, width: w = (h * face.width) / face.height, depth = 0, turn = 0, tip = 0, lean = 0 }: Solid) {
	const [ry, rx, rz] = [turn, tip, lean].map((d) => (d * Math.PI) / 180);
	const place = (px: number, py: number, pz: number): Point => {
		const [x1, z1] = [px * Math.cos(ry) + pz * Math.sin(ry), pz * Math.cos(ry) - px * Math.sin(ry)];
		const [y2, z2] = [py * Math.cos(rx) + z1 * Math.sin(rx), z1 * Math.cos(rx) - py * Math.sin(rx)];
		const near = EYE / (EYE - z2);
		return [x + (x1 * Math.cos(rz) - y2 * Math.sin(rz)) * near, y + (x1 * Math.sin(rz) + y2 * Math.cos(rz)) * near];
	};
	const [l, r, t, b, f, k] = [-w / 2, w / 2, -h / 2, h / 2, depth / 2, -depth / 2];
	const corners: Record<string, Point[]> = { front: [place(l, t, f), place(r, t, f), place(r, b, f), place(l, b, f)] };
	if (depth) {
		corners.spine = [place(l, t, k), place(l, t, f), place(l, b, f), place(l, b, k)];
		corners.fore = [place(r, t, f), place(r, t, k), place(r, b, k), place(r, b, f)];
		corners.top = [place(l, t, k), place(r, t, k), place(r, t, f), place(l, t, f)];
	}
	// Only faces turned this way go round clockwise.
	const faces = Object.entries(corners)
		.filter(([, [a, p, q]]) => (p[0] - a[0]) * (q[1] - a[1]) - (p[1] - a[1]) * (q[0] - a[0]) > 0)
		.map(([side, quad]) => ({ side, m: onto(quad) }));
	const all = Object.values(corners).flat();
	const [left, right] = [Math.max(0, Math.floor(Math.min(...all.map((p) => p[0])))), Math.min(size.width, Math.ceil(Math.max(...all.map((p) => p[0]))))];
	const [high, low] = [Math.max(0, Math.floor(Math.min(...all.map((p) => p[1])))), Math.min(size.height, Math.ceil(Math.max(...all.map((p) => p[1]))))];

	const mask = new Uint8Array(size.width * size.height);
	const paint = new Uint8Array(size.width * size.height * 3);
	const dot = [0, 0, 0];
	const board = 3 / Math.max(depth, 1);
	for (let py = high; py < low; py++)
		for (let px = left; px < right; px++) {
			let [red, green, blue, hits] = [0, 0, 0, 0];
			for (let s = 0; s < 4; s++) {
				const [sx, sy] = [px + (s % 2 ? 0.75 : 0.25), py + (s > 1 ? 0.75 : 0.25)];
				for (const { side, m } of faces) {
					const z = m[6] * sx + m[7] * sy + m[8];
					const u = (m[0] * sx + m[1] * sy + m[2]) / z;
					const v = (m[3] * sx + m[4] * sy + m[5]) / z;
					if (u < 0 || u > 1 || v < 0 || v > 1) continue;
					let shade = 1;
					if (side === 'front') {
						sample(face, u, v, dot);
						// Light falls from the upper right, and a cover bends along its hinge.
						shade = 0.95 + 0.1 * u - 0.09 * v;
						// The far edges catch it, so that a black book does not vanish into a black page.
						const rim = 26 * (smooth(0.985, 1, u) + (depth ? smooth(0.012, 0, v) : 0));
						for (let n = 0; n < 3; n++) dot[n] += rim;
						if (depth) shade *= 1 - 0.3 * bump(u, 0.052, 0.009) + 0.12 * bump(u, 0.075, 0.012);
					} else if (side === 'spine') {
						sample(face, 0.012, v, dot);
						shade = 0.34 + 0.3 * Math.sin(u * Math.PI * 0.62 + 0.2);
					} else {
						// The cut edges of the pages, between two boards.
						const across = side === 'top' ? v : u;
						if (across < board || across > 1 - board) sample(face, side === 'top' ? u : 0.98, side === 'top' ? 0.01 : v, dot);
						else {
							[dot[0], dot[1], dot[2]] = [232, 223, 205];
							shade = 0.9 + 0.1 * Math.sin(across * Math.PI);
						}
						shade *= side === 'top' ? 0.8 : 0.72;
					}
					red += dot[0] * shade;
					green += dot[1] * shade;
					blue += dot[2] * shade;
					hits++;
					break;
				}
			}
			if (!hits) continue;
			const at = py * size.width + px;
			mask[at] = (hits * 255) / 4;
			paint[at * 3] = Math.min(255, red / hits);
			paint[at * 3 + 1] = Math.min(255, green / hits);
			paint[at * 3 + 2] = Math.min(255, blue / hits);
		}

	shadow(canvas, mask, size);
	for (let i = 0; i < mask.length; i++) {
		if (!mask[i]) continue;
		const a = mask[i] / 255;
		for (let n = i * 3; n < i * 3 + 3; n++) canvas[n] += (paint[n] - canvas[n]) * a;
	}
}

/** Soft, and down to the left, away from the light. */
function shadow(canvas: Uint8Array, mask: Uint8Array, { width, height }: Size) {
	const STEP = 5;
	const [w, h] = [width / STEP, height / STEP];
	let soft = new Float32Array(w * h);
	for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) soft[j * w + i] = mask[j * STEP * width + i * STEP] / 255;
	for (const [step, length, lines] of [[1, w, h], [w, h, w], [1, w, h], [w, h, w]]) {
		const next = new Float32Array(w * h);
		const R = 5;
		for (let line = 0; line < lines; line++) {
			const start = step === 1 ? line * w : line;
			for (let i = 0; i < length; i++) {
				let sum = 0;
				for (let k = -R; k <= R; k++) if (i + k >= 0 && i + k < length) sum += soft[start + (i + k) * step];
				next[start + i * step] = sum / (2 * R + 1);
			}
		}
		soft = next;
	}
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			const [u, v] = [(x + 16) / STEP, (y - 22) / STEP];
			const [i, j] = [Math.floor(u), Math.floor(v)];
			if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) continue;
			const at = j * w + i;
			const [fx, fy] = [u - i, v - j];
			const depth = (soft[at] * (1 - fx) + soft[at + 1] * fx) * (1 - fy) + (soft[at + w] * (1 - fx) + soft[at + w + 1] * fx) * fy;
			if (depth < 0.01) continue;
			for (let n = (y * width + x) * 3; n < (y * width + x) * 3 + 3; n++) canvas[n] *= 1 - 0.72 * depth;
		}
}

/** The light, then the things from back to front, then the words. A photograph's worth of bytes, not a drawing's. */
export function compose(scene: Scene, words: Pixels): Uint8Array {
	const size = scene.size ?? WIDE;
	const canvas = light(scene, size);
	for (const solid of scene.solids ?? []) stand(canvas, size, solid);
	const data = new Uint8Array(size.width * size.height * 4);
	for (let i = 0; i < size.width * size.height; i++) {
		// What resvg draws has its transparency multiplied in already.
		const rest = 1 - words.data[i * 4 + 3] / 255;
		for (let n = 0; n < 3; n++) data[i * 4 + n] = Math.min(255, words.data[i * 4 + n] + canvas[i * 3 + n] * rest);
		data[i * 4 + 3] = 255;
	}
	return jpeg.encode({ data, ...size }, 90).data;
}
