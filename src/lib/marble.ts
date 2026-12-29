import type { Dye } from './dye';

/**
 * The sheet that stands in for a picture: petals, or folds of silk, seen so close that they are out of
 * focus. It is drawn from a seed, so everyone has their own. There is one square of it, and everything
 * that shows it, a face, a banner, a link card, is cut from that same square.
 */
type Point = [number, number];

export interface Sheet {
	ground: string;
	/** SVG, 100 by 100. `id` keeps its gradients apart from others on the page. */
	draw: (id: string) => string;
	/** The same in the same measure on a canvas, going on for `spare` beyond every edge. */
	paint: (ctx: CanvasRenderingContext2D, spare: number) => void;
	/** Roughly that, as a CSS background, for before there is a script to draw it. */
	wash: string;
}

/**
 * The field, its shade, its light, a second colour for the light to turn into, and what glows at the
 * heart. A face can be of any colour there is, so that readers are told apart by it.
 */
const INKS = [
	['#8b4df2', '#4f22c4', '#d9a8ff', '#ff8fc6', '#ff9b52'],
	['#0a63ff', '#0532cf', '#6fbcff', '#b9a0ff', '#ffb06e'],
	['#00a071', '#005c5c', '#7fe8b0', '#c9f08e', '#ffd070'],
	['#f2602a', '#9a2fd6', '#ffa36b', '#f58ad8', '#ffd08a'],
	['#ee3f7c', '#a3146a', '#ff9dba', '#d3a0ff', '#ffb765'],
	['#7cc41e', '#13803c', '#d2f27a', '#7fe8b8', '#fff0a0'],
	['#00a6bd', '#0560ab', '#86eae2', '#b3b5ff', '#ffc48c'],
	['#f5b714', '#e0701a', '#ffe27a', '#c8ec7c', '#fff3b8'],
	['#3a2fc0', '#130d55', '#8a8cff', '#dc9bff', '#ff9270'],
	['#e02638', '#8a0d3c', '#ff8a7a', '#ff9dcb', '#ffc46e']
];
/** The app itself keeps to blue and purple: for paper that is nobody's face. */
const QUIET = [
	['#5a4df5', '#2a22c8', '#a8a6ff', '#8fb4ff', '#c0ccff'],
	['#0a63ff', '#0532cf', '#6fbcff', '#a0a8ff', '#9fe0ff'],
	['#00a071', '#005c5c', '#7fe8b0', '#8fe0f0', '#c9f5d8'],
	['#5a5ff5', '#1f1a9c', '#9ab0ff', '#b8a8ff', '#8fd8ff'],
	['#3f7cff', '#1438a8', '#9fc8ff', '#b0a8ff', '#d5e4ff'],
	['#6f5cff', '#3020b0', '#b4b0ff', '#8fa6ff', '#d6dcff'],
	['#00a6bd', '#0560ab', '#86eae2', '#a3b5ff', '#b8f0ff'],
	['#6f8fff', '#3d50dd', '#c9dcff', '#b0a8ff', '#a8ecff'],
	['#3a2fc0', '#130d55', '#8a8cff', '#a08cff', '#6fb8ff'],
	['#0b5f8f', '#06283f', '#5fc4e8', '#8fc8f4', '#a0a8ff']
];

export function generator(seed: string) {
	let state = 2166136261;
	for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** The colours a seed's sheet is made of: its field, then the rest. */
export const inks = (seed: string) => INKS[Math.floor(generator(seed)() * INKS.length)];
/** Those as a dye: what a face without a picture is painted in. */
export const faceDye = (seed: string) => inks(seed) as unknown as Dye;
/** The colours for a sheet that is not a face, from its seed as well. */
export const quiet = (seed: string) => QUIET[Math.floor(generator(seed)() * QUIET.length)] as unknown as Dye;

type Stops = [at: number, colour: string, opacity: number][];
const n = (v: number) => +v.toFixed(1);
const hex = (opacity: number) => Math.round(opacity * 255).toString(16).padStart(2, '0');
const stop = ([at, colour, opacity]: Stops[number]) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${opacity}"/>`;

const sheets = new Map<string, Sheet>();

/** `dye` is for a sheet that has to be in given colours, in the order of INKS. */
export function marble(seed: string, dye?: readonly string[]): Sheet {
	const key = `${dye ?? ''}/${seed}`;
	const known = sheets.get(key);
	if (known) return known;

	const random = generator(seed);
	const between = (low: number, high: number) => low + random() * (high - low);
	const own = INKS[Math.floor(random() * INKS.length)];
	const [ground, shade, light, tint, warm] = dye ?? own;
	const parts: ((id: string) => string)[] = [];
	const strokes: ((ctx: CanvasRenderingContext2D) => void)[] = [];
	const washes: string[] = [];

	/** A round glow, soft without being blurred. */
	const glow = ([x, y]: Point, reach: number, colour: string, opacity: number) => {
		const i = parts.length;
		// CSS measures such a circle by the corner farthest from its centre.
		const corner = Math.hypot(Math.max(x, 100 - x), Math.max(y, 100 - y));
		washes.unshift(`radial-gradient(circle at ${n(x)}% ${n(y)}%,${colour}${hex(opacity * 0.9)},${colour}00 ${n((reach / corner) * 100)}%)`);
		strokes.push((ctx) => {
			const fill = ctx.createRadialGradient(x, y, 0, x, y, reach);
			for (const [at, strength] of [[0, opacity], [0.5, opacity * 0.45], [1, 0]]) fill.addColorStop(at, colour + hex(strength));
			ctx.fillStyle = fill;
			ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2);
		});
		parts.push((id) => `<radialGradient id="${id}${i}" gradientUnits="userSpaceOnUse" cx="${n(x)}" cy="${n(y)}" r="${n(reach)}">${stop([0, colour, opacity])}${stop([0.5, colour, opacity * 0.45])}${stop([1, colour, 0])}</radialGradient><circle cx="${n(x)}" cy="${n(y)}" r="${n(reach)}" fill="url(#${id}${i})"/>`);
	};
	/** A petal from `from`, leaning to one side as it goes, coloured along its length. */
	const petal = ([x, y]: Point, angle: number, length: number, girth: number, bend: number, stops: Stops) => {
		const i = parts.length;
		const [ax, ay] = [Math.cos(angle), Math.sin(angle)];
		const at = (along: number, across: number) => `${n(x + ax * along * length - ay * (across + bend * along * along))} ${n(y + ay * along * length + ax * (across + bend * along * along))}`;
		const d = `M${at(0, 0)}C${at(0.25, -girth * 0.3)} ${at(0.55, -girth * 0.75)} ${at(0.82, -girth * 0.5)}S${at(1.04, -girth * 0.12)} ${at(1, 0)}S${at(0.97, girth * 0.45)} ${at(0.8, girth * 0.5)}S${at(0.22, girth * 0.3)} ${at(0, 0)}z`;
		strokes.push((ctx) => {
			const fill = ctx.createLinearGradient(x, y, x + ax * length, y + ay * length);
			for (const [at, colour, opacity] of stops) fill.addColorStop(at, colour + hex(opacity));
			ctx.fillStyle = fill;
			ctx.fill(new Path2D(d));
		});
		parts.push((id) => `<linearGradient id="${id}${i}" gradientUnits="userSpaceOnUse" x1="${n(x)}" y1="${n(y)}" x2="${n(x + ax * length)}" y2="${n(y + ay * length)}">${stops.map(stop).join('')}</linearGradient><path d="${d}" fill="url(#${id}${i})"/>`);
	};

	// The field is never one flat colour: it is deep at one end and lit at the other.
	const side = random() < 0.5 ? -1 : 1;
	glow([50 + side * between(20, 45), between(70, 105)], between(70, 95), shade, 0.95);
	glow([50 - side * between(20, 45), between(-10, 25)], between(50, 70), light, 0.5);

	if (random() < 0.6) {
		// Flowers: two hearts, each with its petals fanned to one side of it.
		const up = random() < 0.5;
		for (let h = 0; h < 2; h++) {
			const heart: Point = [(h + between(0.2, 0.8)) * 50, (h === 0) === up ? between(66, 104) : between(-4, 32)];
			// They open inwards, or a sheet could be left with nothing in the middle of it.
			const middle = Math.atan2(50 - heart[1], 50 - heart[0]) + between(-0.45, 0.45);
			const count = 3 + Math.floor(random() * 2);
			for (let i = 0; i < count; i++) {
				const angle = middle + (i - (count - 1) / 2) * between(0.5, 0.75);
				petal(heart, angle, between(50, 84), between(22, 34), between(-16, 16), [[0, warm, 1], [0.2, random() < 0.6 ? warm : tint, 0.85], [0.42, tint, 0.7], [0.72, light, 0.62], [1, light, 0.08]]);
			}
			glow(heart, between(15, 24), warm, 0.9);
		}
	} else {
		// Silk: long folds that all run one way, the warm ones on one side.
		const angle = side * between(0.45, 0.95);
		const start = Math.floor(random() * 3);
		glow([side > 0 ? 0 : 100, between(5, 45)], between(70, 100), warm, 0.95);
		for (let i = 0; i < 5; i++) {
			const colour = [tint, warm, light][(i + start) % 3];
			const length = between(100, 150);
			const [x, y] = [(i + between(0.2, 0.8)) * 20, between(12, 88)];
			petal([x - (Math.cos(angle) * length) / 2, y - (Math.sin(angle) * length) / 2], angle, length, between(18, 36), between(-22, 22), [[0, colour, 0], [0.3, colour, 0.85], [0.62, i % 2 ? tint : light, 0.7], [1, colour, 0]]);
			if (i % 2) petal([x - (Math.cos(angle) * length) / 2 + 16, y - (Math.sin(angle) * length) / 2], angle, length, between(10, 16), between(-10, 10), [[0, shade, 0], [0.5, shade, 0.55], [1, shade, 0]]);
		}
	}

	const sheet: Sheet = {
		ground,
		draw: (id) => parts.map((part) => part(id)).join(''),
		paint(ctx, spare) {
			ctx.fillStyle = ground;
			ctx.fillRect(-spare, -spare, 100 + spare * 2, 100 + spare * 2);
			for (const stroke of strokes) stroke(ctx);
		},
		wash: [...washes, ground].join(',')
	};
	if (sheets.size > 400) sheets.clear();
	sheets.set(key, sheet);
	return sheet;
}

/** A number from 0 to 1 that keeps one sheet out of step with the next. */
export const phaseOf = (seed: string): number => [...seed].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7) / 9973;

/** How large its cells are, in CSS pixels, on a sheet so many high: as many on every face, but never dust. */
export const cellOf = (height: number): number => Math.min(6.2, Math.max(2.8, height / 18));
