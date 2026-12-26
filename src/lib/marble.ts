/**
 * The sheet that stands in for a picture: petals, or folds of silk, seen so close that they are out of
 * focus. It is drawn from a seed, so everyone has their own, and the same one dresses their profile and
 * their link cards. Whoever draws it has only to blur it.
 */
type Point = [number, number];

export interface Sheet {
	ground: string;
	/** SVG on a square 100 high and `100 * ratio` wide. `id` keeps its gradients apart from others on the page. */
	draw: (id: string) => string;
	/** The same in the same measure on a canvas, going on for `spare` beyond every edge. */
	paint: (ctx: CanvasRenderingContext2D, spare: number) => void;
	/** Roughly that, as a CSS background, for before there is a script to draw it. */
	wash: string;
}

/** The field, its shade, its light, a second colour for the light to turn into, and the warmth at the heart. */
const INKS = [
	['#8b4df2', '#4f22c4', '#d9a8ff', '#ff8fc6', '#ff9b52'],
	['#0a63ff', '#0532cf', '#6fbcff', '#b9a0ff', '#ffb06e'],
	['#00a071', '#005c5c', '#7fe8b0', '#c9f08e', '#ffd070'],
	['#f2602a', '#9a2fd6', '#ffa36b', '#f58ad8', '#ffd08a'],
	['#ee3f7c', '#a3146a', '#ff9dba', '#d3a0ff', '#ffb765'],
	['#ff7f24', '#d93a1c', '#ffc27a', '#ff9dc4', '#ffe9b0'],
	['#00a6bd', '#0560ab', '#86eae2', '#b3b5ff', '#ffc48c'],
	['#6f8fff', '#3d50dd', '#c9dcff', '#ffbfe3', '#ffd39a'],
	['#3a2fc0', '#130d55', '#8a8cff', '#dc9bff', '#ff9270'],
	['#0b5f8f', '#06283f', '#5fc4e8', '#8fe3c4', '#ffb27c']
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

type Stops = [at: number, colour: string, opacity: number][];
const n = (v: number) => +v.toFixed(1);
const hex = (opacity: number) => Math.round(opacity * 255).toString(16).padStart(2, '0');
const stop = ([at, colour, opacity]: Stops[number]) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${opacity}"/>`;

const sheets = new Map<string, Sheet>();

/** `dye` is for a sheet that has to be in given colours, in the order of INKS. */
export function marble(seed: string, { ratio = 1, dye }: { ratio?: number; dye?: readonly string[] } = {}): Sheet {
	const key = `${ratio}/${dye ?? ''}/${seed}`;
	const known = sheets.get(key);
	if (known) return known;

	const random = generator(seed);
	const between = (low: number, high: number) => low + random() * (high - low);
	const own = INKS[Math.floor(random() * INKS.length)];
	const [ground, shade, light, tint, warm] = dye ?? own;
	const width = 100 * ratio;
	// A long sheet is only a small part of a long bed, so things in it are larger.
	const scale = ratio > 1.5 ? 1.75 : 1;
	const parts: ((id: string) => string)[] = [];
	const strokes: ((ctx: CanvasRenderingContext2D) => void)[] = [];
	const washes: string[] = [];

	/** A round glow, soft without being blurred. */
	const glow = ([x, y]: Point, reach: number, colour: string, opacity: number) => {
		const i = parts.length;
		// CSS measures such a circle by the corner farthest from its centre.
		const corner = Math.hypot(Math.max(x, width - x), Math.max(y, 100 - y));
		washes.unshift(`radial-gradient(circle at ${n(x / ratio)}% ${n(y)}%,${colour}${hex(opacity * 0.9)},${colour}00 ${n((reach / corner) * 100)}%)`);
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
	for (let x = 50; x < width + 40; x += 110) {
		glow([x + side * between(20, 45), between(70, 105)], between(70, 95), shade, 0.95);
		glow([x - side * between(20, 45), between(-10, 25)], between(50, 70), light, 0.5);
	}

	if (random() < 0.6) {
		// Flowers: a few hearts, each with its petals fanned to one side of it.
		const hearts = Math.max(2, Math.round(ratio * 0.75));
		const up = random() < 0.5;
		for (let h = 0; h < hearts; h++) {
			const heart: Point = [((h + between(0.2, 0.8)) / hearts) * width, (h % 2 === 0) === up ? between(66, 104) : between(-4, 32)];
			// They open inwards, or a sheet could be left with nothing in the middle of it.
			const middle = Math.atan2(50 - heart[1], (width / 2 - heart[0]) / ratio) + between(-0.45, 0.45);
			const count = 3 + Math.floor(random() * 2);
			for (let i = 0; i < count; i++) {
				const angle = middle + (i - (count - 1) / 2) * between(0.5, 0.75);
				petal(heart, angle, between(50, 84) * scale, between(22, 34) * scale, between(-16, 16) * scale, [[0, warm, 1], [0.2, random() < 0.6 ? warm : tint, 0.85], [0.42, tint, 0.7], [0.72, light, 0.62], [1, light, 0.08]]);
			}
			glow(heart, between(15, 24) * scale, warm, 0.9);
		}
	} else {
		// Silk: long folds that all run one way, the warm ones on one side.
		const angle = side * (ratio > 1.5 ? between(0.22, 0.42) : between(0.45, 0.95));
		const folds = Math.round(3.5 + ratio * 1.3);
		const start = Math.floor(random() * 3);
		glow([side > 0 ? 0 : width, between(5, 45)], between(70, 100), warm, 0.95);
		for (let i = 0; i < folds; i++) {
			const colour = [tint, warm, light][(i + start) % 3];
			const length = between(100, 150) * scale;
			const [x, y] = [((i + between(0.2, 0.8)) / folds) * width, between(12, 88)];
			petal([x - (Math.cos(angle) * length) / 2, y - (Math.sin(angle) * length) / 2], angle, length, between(18, 36) * (scale > 1 ? 1.25 : 1), between(-22, 22), [[0, colour, 0], [0.3, colour, 0.85], [0.62, i % 2 ? tint : light, 0.7], [1, colour, 0]]);
			if (i % 2) petal([x - (Math.cos(angle) * length) / 2 + 16, y - (Math.sin(angle) * length) / 2], angle, length, between(10, 16), between(-10, 10), [[0, shade, 0], [0.5, shade, 0.55], [1, shade, 0]]);
		}
	}

	const sheet: Sheet = {
		ground,
		draw: (id) => parts.map((part) => part(id)).join(''),
		paint(ctx, spare) {
			ctx.fillStyle = ground;
			ctx.fillRect(-spare, -spare, width + spare * 2, 100 + spare * 2);
			for (const stroke of strokes) stroke(ctx);
		},
		wash: [...washes, ground].join(',')
	};
	if (sheets.size > 400) sheets.clear();
	sheets.set(key, sheet);
	return sheet;
}
