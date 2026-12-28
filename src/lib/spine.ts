import { cloth } from './cloth';
import { luminance } from './light';

/**
 * The back of a book, made out of its front: the picture goes on round the edge, and what is printed on
 * it takes its colours from there too. Without a picture it is bound in the same cloth as its front.
 * Spine.svelte draws it on the page and server/og.ts on a picture.
 */

/** Read off a cover: what the back is made of and what is printed on it, then a second colour and what goes on that. */
export interface Skin {
	paper: string;
	ink: string;
	band: string;
	print: string;
}

/** How many dots of a cover are looked at, across and down. */
export const [ACROSS, DOWN] = [24, 36];
/** How much of the cover's width is drawn out over the whole back. */
export const EDGE = 0.07;

type Rgb = [number, number, number];
const hex = (c: Rgb) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const contrast = (a: Rgb, b: Rgb) => {
	const [x, y] = [luminance(a), luminance(b)];
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const [LIGHT, DARK]: Rgb[] = [[255, 253, 248], [20, 16, 12]];
const readable = (on: Rgb): Rgb => (contrast(on, LIGHT) > contrast(on, DARK) ? LIGHT : DARK);

/** From the dots of a cover, RGBA, ACROSS by DOWN. */
export function skinFrom(pixels: ArrayLike<number>): Skin {
	const edge: Rgb = [0, 0, 0];
	for (let y = 0; y < DOWN; y++) for (let x = 0; x < 3; x++) for (let n = 0; n < 3; n++) edge[n] += pixels[(y * ACROSS + x) * 4 + n] / (DOWN * 3);
	const bins = new Map<number, { weight: number; sum: Rgb }>();
	for (let i = 0; i < pixels.length; i += 4) {
		const c: Rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
		const key = (c[0] >> 5) * 64 + (c[1] >> 5) * 8 + (c[2] >> 5);
		const bin = bins.get(key) ?? { weight: 0, sum: [0, 0, 0] };
		const colour = (Math.max(...c) - Math.min(...c)) / 255;
		const far = Math.hypot(c[0] - edge[0], c[1] - edge[1], c[2] - edge[2]) / 441;
		// What catches the eye and is not what the back is made of already.
		const weight = (0.08 + colour) * far;
		bin.weight += weight;
		c.forEach((v, n) => (bin.sum[n] += v * weight));
		bins.set(key, bin);
	}
	const top = [...bins.values()].sort((a, b) => b.weight - a.weight)[0];
	const second: Rgb = top.weight > 0.5 ? (top.sum.map((v) => v / top.weight) as Rgb) : (edge.map((v) => (luminance(edge) > 0.4 ? v * 0.35 : v + (255 - v) * 0.6)) as Rgb);
	const ink = contrast(second, edge) > 4.5 ? second : readable(edge);
	return { paper: hex(edge), ink: hex(ink), band: hex(second), print: hex(contrast(edge, second) > 4.5 ? edge : readable(second)) };
}

/** For a book without a picture. */
export function skinOf(title: string): Skin {
	const { paper, ink, pale, deep } = cloth(title);
	return { paper, ink, band: paper === pale ? deep : pale, print: paper === pale ? pale : deep };
}

/** Its picture drawn out, or a piece of it let in, or plain with two bands, or with a label stuck on. */
const LOOKS = ['wrap', 'wrap', 'art', 'bands', 'label'] as const;
export interface Dress {
	look: (typeof LOOKS)[number];
	/** How tall it is among others, 0.8 to 1. */
	tall: number;
	/** 0 to 1, for whatever else is to be different. */
	luck: number;
}
export function dress(title: string): Dress {
	let hash = 7;
	for (const ch of title) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x01000193);
	const next = (n: number) => ((Math.imul(hash ^ (hash >>> 13), 0x5bd1e995 + n * 2) ^ (hash >>> 7)) >>> 0) / 2 ** 32;
	return { look: LOOKS[Math.floor(next(1) * LOOKS.length)], tall: 0.8 + next(2) * 0.2, luck: next(3) };
}

/** What there is room for on a back: the title without what comes after a colon, and not too much of it. */
export function lettering(title: string, most = 42): string {
	const main = title.replace(/^[\s.…“"']+/, '').split(/[:;(\[]| - | – /)[0].trim() || title;
	if (main.length <= most) return main;
	return main.slice(0, most + 1).replace(/\s+\S*$/, '').replace(/\s+(the|of|and|a|an|to|in|on|for|with)$/i, '');
}

/** How thick it is beside others. */
export const girth = (pages: number | null | undefined): number => 0.62 + Math.min(1, (pages ?? 260) / 900) * 0.95;
