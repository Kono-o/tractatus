/**
 * Marbled endpapers, the swirled sheets bound into old books, drawn from a seed. Ink is dropped on a
 * bath and pushes the earlier drops aside, then combs are pulled through it. Every reader has one:
 * it stands in for a picture, and the same sheet dresses profiles and share images. What is shown is
 * out of focus: the shapes are only here to be blurred.
 *
 * The physics is Jaffer's mathematical marbling: each step is a closed-form move of every point.
 */
type Point = [number, number];
type Move = (point: Point) => Point;

export interface Sheet {
	ground: string;
	inks: { d: string; fill: string }[];
}

/** Bath, then four inks. Pastels against one dark or deep tone, so a sheet still reads at 20px. */
const INKS = [
	['#cfc5f3', '#4a4180', '#f3c3cf', '#f6f1ea', '#a698e0'],
	['#b7d5ee', '#2f5273', '#f3e6b8', '#f7f5ef', '#7fadd4'],
	['#c0dcc0', '#35593f', '#f5cfb3', '#f6f4e9', '#8dba93'],
	['#f6cfb3', '#8a4a3a', '#c3d9ec', '#fbf4ea', '#e6a583'],
	['#f3c1cb', '#7d3b55', '#d2e0c0', '#fbf1ee', '#dc8fa4'],
	['#f0e2ac', '#76622c', '#cfc3f0', '#fbf8ea', '#dcbd72'],
	['#b8dfda', '#2b5a5c', '#f5c6bf', '#f1f7f2', '#7bb9b4'],
	['#ebe5da', '#454a63', '#b7d5ee', '#f3c1cb', '#a5abc8'],
	['#38335f', '#cfc5f3', '#b8dfda', '#f6f1ea', '#8a7dc8'],
	['#244653', '#b7d5ee', '#f6cfb3', '#f4f2ea', '#6a9fb3']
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

/** Teeth `gap` apart drawn through the bath at `angle`. A gap of 0 is a single stylus. */
function comb(angle: number, [bx, by]: Point, gap: number, pull: number, spread: number): Move {
	const [mx, my] = [Math.cos(angle), Math.sin(angle)];
	return ([x, y]) => {
		let d = Math.abs((x - bx) * -my + (y - by) * mx);
		if (gap) d = gap / 2 - Math.abs((d % gap) - gap / 2);
		const shift = (pull * spread) / (d + spread);
		return [x + shift * mx, y + shift * my];
	};
}

function wave(angle: number, height: number, length: number, phase: number): Move {
	const [mx, my] = [Math.cos(angle), Math.sin(angle)];
	return ([x, y]) => {
		const shift = height * Math.sin(((x * -my + y * mx) / length) * Math.PI * 2 + phase);
		return [x + shift * mx, y + shift * my];
	};
}

/** A stylus turned round one point, dragging the ink with it. */
function curl([cx, cy]: Point, turn: number, reach: number): Move {
	return ([x, y]) => {
		const [dx, dy] = [x - cx, y - cy];
		const a = turn * Math.exp(-Math.hypot(dx, dy) / reach);
		return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
	};
}

/** The colours a seed's sheet is made of: its bath, then its inks. */
export const inks = (seed: string) => INKS[Math.floor(generator(seed)() * INKS.length)];

const sheets = new Map<string, Sheet>();

/**
 * The sheet is drawn on a bath 100 high and `100 * ratio` wide. `detail` is points per drop: a page
 * carries dozens of these, so no more than it takes.
 */
export function marble(seed: string, { ratio = 1, detail = 22 }: { ratio?: number; detail?: number } = {}): Sheet {
	const key = `${ratio}/${detail}/${seed}`;
	const known = sheets.get(key);
	if (known) return known;

	const random = generator(seed);
	const between = (low: number, high: number) => low + random() * (high - low);
	const [ground, ...colours] = INKS[Math.floor(random() * INKS.length)];
	const width = 100 * ratio;
	const drops: { points: Point[]; fill: string }[] = [];

	const drop = ([cx, cy]: Point, radius: number, fill: string) => {
		for (const { points } of drops)
			for (const point of points) {
				const [dx, dy] = [point[0] - cx, point[1] - cy];
				const push = Math.sqrt(1 + (radius * radius) / Math.max(0.01, dx * dx + dy * dy));
				point[0] = cx + dx * push;
				point[1] = cy + dy * push;
			}
		drops.push({ fill, points: Array.from({ length: detail }, (_, i) => [cx + radius * Math.cos((i / detail) * Math.PI * 2), cy + radius * Math.sin((i / detail) * Math.PI * 2)]) });
	};

	const wide = ratio > 1.5;
	const middle: Point = [width / 2, 50];
	const lean = between(0, Math.PI);
	const centres: Point[] = [];
	const first = Math.floor(random() * colours.length);
	let moves: Move[];
	if (wide) {
		// A sheet for a banner or a card: the drops have been drawn out into ribbons lying across it.
		// Each is painted down to the bottom edge and the next covers all but a strip of it.
		let y = -45;
		for (let i = 0; y < 135; i++) {
			const points: Point[] = Array.from({ length: detail }, (_, n) => [(-0.1 + (1.2 * n) / (detail - 1)) * width, y]);
			drops.push({ fill: [...colours, ground][(first + i) % 5], points: [...points, [width * 1.3, 400], [width * -0.3, 400]] });
			y += random() < 0.3 ? between(3, 6) : between(9, 21);
		}
		const curls = Math.max(1, Math.round(ratio / 1.6));
		const tilt = between(-0.12, 0.12);
		moves = [
			wave(Math.PI / 2, between(9, 15), between(110, 170), random() * 6),
			...Array.from({ length: curls }, (_, i) => curl([((i + between(0.25, 0.75)) / curls) * width, between(20, 80)], between(2.4, 3.8) * (random() < 0.5 ? -1 : 1), between(26, 40))),
			wave(tilt, between(6, 12), between(80, 120), random() * 6),
			wave(Math.PI / 2 + tilt, between(3, 7), between(75, 105), random() * 6)
		];
	} else {
		// Two or three wells, each fed ring inside ring.
		const wells = random() < 0.4 ? 2 : 3;
		for (let i = 0; i < wells; i++) centres.push([((i + between(0.2, 0.8)) / wells) * width, between(15, 85)]);
		const rings = random() < 0.4 ? 3 : 4;
		for (let ring = 0; ring < rings; ring++) centres.forEach((centre, i) => drop([centre[0] + between(-5, 5), centre[1] + between(-5, 5)], between(17, 24) - ring * 1.5, colours[(first + ring + (i % 2)) % colours.length]));
		moves = [
			() => [wave(lean, between(8, 15), between(55, 90), random() * 6), wave(lean + 1.4, between(4, 9), between(40, 60), random() * 6)],
			() => [comb(lean, middle, between(26, 36), between(24, 36), 4), comb(lean + Math.PI, [width / 2 + 15, 65], between(26, 36), between(20, 30), 4)],
			() => centres.map((centre, i) => curl(centre, between(2.2, 4) * (i % 2 ? -1 : 1), between(18, 30))),
			() => [comb(lean, middle, between(20, 28), between(22, 32), 3), wave(lean + Math.PI / 2, between(6, 10), between(36, 55), random() * 6)],
			() => [wave(lean, 7, 60, random() * 6), ...centres.map((centre) => comb(between(0, 6.28), centre, 0, between(22, 36), between(7, 12)))]
		][Math.floor(random() * 5)]();
	}
	for (const move of moves) for (const { points } of drops) points.forEach((point, i) => (points[i] = move(point)));

	const at = ([x, y]: Point) => `${Math.round(x)} ${Math.round(y)}`;
	const half = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
	const sheet = {
		ground,
		inks: drops.map(({ points, fill }) => ({
			fill,
			d: `M${at(half(points[points.length - 1], points[0]))}${points.map((p, i) => `Q${at(p)} ${at(half(p, points[(i + 1) % points.length]))}`).join('')}Z`
		}))
	};
	if (sheets.size > 400) sheets.clear();
	sheets.set(key, sheet);
	return sheet;
}
