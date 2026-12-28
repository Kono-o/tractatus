/**
 * What a link preview is painted on: the light of the page it leads to. It is worked out dot by dot,
 * because a gradient in SVG shows its steps on black.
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

/** A whole phone, for the places where a picture is shown for a day. */
export const STORY: Size = { width: 1080, height: 1920 };

export interface Pixels {
	width: number;
	height: number;
	data: Uint8Array;
}

export interface Glow {
	mood: Mood;
	/** Where along the top the light comes from, 0 to 1, and how far down it falls. */
	source?: number;
	fall?: number;
	/** Any number: which moment of the drifting light this is. */
	moment?: number;
}

const render = (svg: string) => new Resvg(svg, { font: { loadSystemFonts: false } }).render();
export const raster = (svg: string): Pixels => {
	const { width, height, pixels } = render(svg);
	return { width, height, data: pixels };
};

/** From nothing at one number to everything at the other. */
const smooth = (from: number, to: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
	return t * t * (3 - 2 * t);
};

/**
 * How bright each step may be. It is more than behind a page, where whole columns of small words lie on
 * it, and still less than the sheet beside the words, which is what should be seen first.
 */
const GLOW = [0.012, 0.036, 0.07, 0.095, 0.12];
const SOFT = [0.55, 0.85];

/** One moment of the light in Light.svelte. Drawn small and stretched, since nothing in it is sharp. */
function light({ mood, source = 0.5, fall = 0.72, moment = 0 }: Glow, { width, height }: Size): Uint8Array {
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

/** A sheet that lies on the light, under everything else, with round corners. */
export interface Paper {
	pixels: Pixels;
	left: number;
	top: number;
	radius: number;
}

/** The light, a sheet on it, and over both the words and everything beside them. */
export function compose(glow: Glow, over: Pixels, paper?: Paper): Pixels {
	const under = light(glow, over);
	if (paper) lay(under, over.width, paper);
	return merged(under, over);
}

/** Where paper is lit: its middle, and how far that reaches across and down, all as shares of the picture. `share` is how much of it is seen there. */
export interface Pool {
	x: number;
	y: number;
	across: number;
	down: number;
	share: number;
}
/** The words on a sheet that is lit in one place and goes out into black around it, as it does behind the slides. */
export function lit(sheet: Pixels, over: Pixels, { x: cx, y: cy, across, down, share }: Pool): Pixels {
	const { width, height } = over;
	const under = new Uint8Array(width * height * 3);
	let grain = 1;
	for (let y = 0; y < height; y++) {
		const v = ((y + 0.5) / height - cy) / down;
		for (let x = 0; x < width; x++) {
			const u = ((x + 0.5) / width - cx) / across;
			const r = u * u + v * v;
			if (r >= 1) continue;
			const part = share * Math.exp(-r * 2.6244) * (1 - r * r);
			grain = Math.imul(grain, 1664525) + 1013904223;
			const noise = (grain >>> 16) / 65536;
			const [from, to] = [(Math.min(sheet.height - 1, Math.floor((y * sheet.height) / height)) * sheet.width + Math.min(sheet.width - 1, Math.floor((x * sheet.width) / width))) * 4, (y * width + x) * 3];
			for (let n = 0; n < 3; n++) under[to + n] = sheet.data[from + n] * part + noise;
		}
	}
	return merged(under, over);
}

function merged(under: Uint8Array, over: Pixels): Pixels {
	const { width, height } = over;
	const data = new Uint8Array(width * height * 4);
	for (let i = 0; i < width * height; i++) {
		// What resvg draws has its transparency multiplied in already.
		const rest = 1 - over.data[i * 4 + 3] / 255;
		for (let n = 0; n < 3; n++) data[i * 4 + n] = Math.min(255, over.data[i * 4 + n] + under[i * 3 + n] * rest);
		data[i * 4 + 3] = 255;
	}
	return { width, height, data };
}

function lay(under: Uint8Array, across: number, { pixels: { width, height, data }, left, top, radius }: Paper): void {
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			// How far into the rounded part of a corner this is, if it is in one.
			const dx = Math.max(radius - x - 0.5, x + 0.5 - (width - radius), 0);
			const dy = Math.max(radius - y - 0.5, y + 0.5 - (height - radius), 0);
			const share = dx && dy ? Math.min(1, Math.max(0, radius + 0.5 - Math.hypot(dx, dy))) : 1;
			if (!share) continue;
			const [from, to] = [(y * width + x) * 4, ((y + top) * across + x + left) * 3];
			for (let n = 0; n < 3; n++) under[to + n] += (data[from + n] - under[to + n]) * share;
		}
}

/** A photograph's worth of bytes, not a drawing's. */
export const encode = ({ data, width, height }: Pixels, quality: number): Uint8Array => jpeg.encode({ data, width, height }, quality).data;
