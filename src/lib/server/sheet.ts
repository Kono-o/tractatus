/**
 * What the `marble` shader in paint.ts draws, worked out in numbers, for the pictures that go with a
 * link. A few milliseconds, where an SVG filter took more than a second.
 */
import type { Mood } from '$lib/light';
import { cellOf, marble, phaseOf } from '$lib/marble';
import { raster, type Pixels } from './scene';

const [DOTS, SPARE] = [16, 5];
const WHOLE = DOTS + SPARE * 2;
const beds = new Map<string, Uint8Array>();

function bedOf(seed: string, dye?: readonly string[]): Uint8Array {
	const key = `${dye ?? ''}/${seed}`;
	let bed = beds.get(key);
	if (!bed) {
		const { ground, draw } = marble(seed, dye);
		const [from, side] = [(-SPARE / DOTS) * 100, (WHOLE / DOTS) * 100];
		bed = raster(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${from} ${from} ${side} ${side}" width="${WHOLE}" height="${WHOLE}"><rect x="${from}" y="${from}" width="${side}" height="${side}" fill="${ground}"/>${draw('i')}</svg>`).data;
		if (beds.size > 60) beds.clear();
		beds.set(key, bed);
	}
	return bed;
}

const fract = (v: number) => v - Math.floor(v);
function hash(x: number, y: number): number {
	[x, y] = [fract(x * 123.34), fract(y * 456.21)];
	const d = x * (x + 45.32) + y * (y + 45.32);
	return fract((x + d) * (y + d));
}
const clamp = (v: number, low = 0, high = 1) => (v < low ? low : v > high ? high : v);
const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};
const overlay = (b: number, s: number) => (b < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s));

/** The four shares of a cubic filter. */
const spline = (f: number) => {
	const [g, h] = [f * f, f * f * f];
	const a = ((1 - f) * (1 - f) * (1 - f)) / 6;
	const b = (4 - 6 * g + 3 * h) / 6;
	return [a, b, 1 - a - b - h / 6, h / 6];
};

/** One reader's sheet, or in the colours of a light, `width` by `height` dots. `dense` is how many dots there are to a CSS pixel. */
export function sheetOf(seed: string, width: number, height: number, { mood, dense = 2 }: { mood?: Mood; dense?: number } = {}): Pixels {
	const bed = bedOf(seed, mood && [mood[1], mood[0], mood[2], mood[3], mood[4]]);
	const phase = phaseOf(seed);
	const t = phase * 40;
	const shape = width / height;
	const [spanX, spanY] = [Math.min(shape, 1), Math.max(Math.min(1 / shape, 1), 0.5)];
	const slant = 0.2 * smooth(1.4, 3, shape);
	const swirl = 0.3 * Math.sin(t * 0.27);
	const [cos, sin] = [Math.cos(swirl), Math.sin(swirl)];

	// The colours change slowly over the sheet, so one in eight dots is reckoned and the rest lie between.
	const STEP = 8;
	const [w, h] = [Math.ceil(width / STEP) + 1, Math.ceil(height / STEP) + 1];
	const small = new Float32Array(w * h * 3);
	for (let j = 0; j < h; j++)
		for (let i = 0; i < w; i++) {
			const [fx, fy] = [(i * STEP) / width - 0.5, (j * STEP) / height - 0.5];
			const [ax, ay] = [fx * spanX + fy * slant, fy * spanY];
			const [bx, by] = [0.5 + ax, 0.5 + ay];
			const flowX = (Math.sin(by * 4.1 + t) + 0.6 * Math.sin(by * 7.3 - t * 0.7 + bx * 2)) * 0.066;
			const flowY = (Math.cos(bx * 3.3 - t * 0.8) + 0.6 * Math.sin(bx * 5.9 + t * 0.6)) * 0.066;
			const [px, py] = [0.5 + ax * cos - ay * sin, 0.5 + ax * sin + ay * cos];
			const [u, v] = [(px + flowX) * DOTS + SPARE - 0.5, (py + flowY) * DOTS + SPARE - 0.5];
			const [iu, iv] = [Math.floor(u), Math.floor(v)];
			const [wu, wv] = [spline(u - iu), spline(v - iv)];
			let [r, g, b] = [0, 0, 0];
			for (let m = 0; m < 4; m++)
				for (let n = 0; n < 4; n++) {
					const at = (clamp(iv + m - 1, 0, WHOLE - 1) * WHOLE + clamp(iu + n - 1, 0, WHOLE - 1)) * 4;
					const share = (wu[n] * wv[m]) / 255;
					r += bed[at] * share;
					g += bed[at + 1] * share;
					b += bed[at + 2] * share;
				}
			const angle = 0.16 * Math.sin(t * 0.42 + px * 1.3 + py * 1.1);
			const [s, k] = [Math.sin(angle), Math.cos(angle)];
			const at = (j * w + i) * 3;
			small[at] = clamp((0.213 + k * 0.787 - s * 0.213) * r + (0.715 - k * 0.715 - s * 0.715) * g + (0.072 - k * 0.072 + s * 0.928) * b);
			small[at + 1] = clamp((0.213 - k * 0.213 + s * 0.143) * r + (0.715 + k * 0.285 + s * 0.14) * g + (0.072 - k * 0.072 - s * 0.283) * b);
			small[at + 2] = clamp((0.213 - k * 0.213 - s * 0.787) * r + (0.715 - k * 0.715 + s * 0.715) * g + (0.072 + k * 0.928 + s * 0.072) * b);
		}

	const cell = cellOf(height / dense) * dense;
	const [aim, lean] = [Math.cos(phase * 6.28), Math.sin(phase * 6.28)];
	// What each cell does to the colour under it, once for all its dots.
	const [left, top] = [Math.floor(-width / 2 / cell + 0.5), Math.floor(-height / 2 / cell + 0.5)];
	const across = Math.ceil(width / cell) + 2;
	const lit = new Float32Array(across * (Math.ceil(height / cell) + 2));
	for (let n = 0; n < lit.length; n++) {
		const [x, y] = [left + (n % across), top + Math.floor(n / across)];
		const luck = hash(x + phase * 91, y + phase * 91);
		const wave = 0.5 + 0.5 * Math.sin(((x * aim + y * lean) * cell * 5.2) / height - t * 0.9 + luck * 1.6);
		lit[n] = 0.05 + (luck < 0.42 ? 0.24 * wave * wave : 0) - (luck > 0.88 ? 0.13 * (1 - wave) : 0);
	}

	const data = new Uint8Array(width * height * 4);
	let grain = 1 + Math.floor(phase * 1e6);
	for (let y = 0, out = 0; y < height; y++) {
		const j = Math.floor(y / STEP);
		const v = y / STEP - j;
		const gy = (y + 0.5 - height / 2) / cell + 0.5;
		const row = Math.floor(gy);
		const dy = Math.max(Math.abs(gy - row - 0.5) - 0.085, 0);
		for (let x = 0; x < width; x++, out += 4) {
			const i = Math.floor(x / STEP);
			const u = x / STEP - i;
			const gx = (x + 0.5 - width / 2) / cell + 0.5;
			const column = Math.floor(gx);
			const dx = Math.max(Math.abs(gx - column - 0.5) - 0.085, 0);
			const mark = clamp(0.5 - (Math.sqrt(dx * dx + dy * dy) - 0.145) * cell);
			const light = lit[(row - top) * across + column - left];
			const share = mark * Math.abs(light);
			grain = (Math.imul(grain, 1103515245) + 12345) & 0x7fffffff;
			const speck = 0.05 + (grain / 0x7fffffff) * 0.9;
			const at = (j * w + i) * 3;
			for (let n = 0; n < 3; n++) {
				const above = small[at + n] + (small[at + 3 + n] - small[at + n]) * u;
				const below = small[at + w * 3 + n] + (small[at + w * 3 + 3 + n] - small[at + w * 3 + n]) * u;
				let value = above + (below - above) * v;
				if (share > 0) value += (overlay(value, light < 0 ? 0 : 1) - value) * share;
				value += (overlay(value, speck) - value) * 0.2;
				data[out + n] = clamp(value) * 255;
			}
			data[out + 3] = 255;
		}
	}
	return { width, height, data };
}
