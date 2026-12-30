/**
 * The real materials an app icon can be made of, painted dot by dot: satin, leather, metal, wood and the
 * night sky. Each is a square of `side` dots which stands for 150 of the units an icon is drawn in, of
 * which the middle 100 are seen.
 */
type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => v + (b[i] - v) * t) as Rgb;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => ((v = clamp((v - a) / (b - a))), v * v * (3 - 2 * v));
/** Through several colours, the first at 0 and the last at 1. */
const ramp = (colours: Rgb[], t: number): Rgb => {
	const at = clamp(t) * (colours.length - 1);
	const i = Math.min(colours.length - 2, Math.floor(at));
	return mix(colours[i], colours[i + 1], at - i);
};

/** The same number for the same place, always. */
function hash(x: number, y: number, seed: number): number {
	let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 1274126177);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, seed: number): number {
	const [i, j] = [Math.floor(x), Math.floor(y)];
	const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
	const [a, b, c, d] = [hash(i, j, seed), hash(i + 1, j, seed), hash(i, j + 1, seed), hash(i + 1, j + 1, seed)];
	return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number, seed: number, octaves = 4) => {
	let [sum, share, all] = [0, 0.5, 0];
	for (let n = 0; n < octaves; n++, share /= 2, x *= 2.03, y *= 2.03) (sum += noise(x, y, seed + n) * share), (all += share);
	return sum / all;
};
/** How far to the nearest of points strewn about, and to the one after it. */
function cells(x: number, y: number, seed: number): [number, number] {
	let [one, two] = [9, 9];
	const [i, j] = [Math.floor(x), Math.floor(y)];
	for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
		const far = Math.hypot(a + hash(a, b, seed) - x, b + hash(a, b, seed + 1) - y);
		if (far < one) [one, two] = [far, one];
		else if (far < two) two = far;
	}
	return [one, two];
}

/** What has a height is lit from above on the left. `shine` for what is smooth. */
function lit(height: (x: number, y: number) => number, colour: (x: number, y: number, h: number) => Rgb, deep: number, shine: number) {
	return (x: number, y: number): Rgb => {
		const [h, e] = [height(x, y), 0.32];
		const [dx, dy] = [(height(x + e, y) - h) * deep, (height(x, y + e) - h) * deep];
		const long = Math.hypot(dx, dy, 1);
		const light = (dx * 0.42 + dy * 0.62 + 0.66) / long;
		const glint = Math.pow(clamp(light), 24) * shine;
		// The middle of the upper half is nearest to the lamp.
		const lamp = 1.12 - 0.62 * smooth(18, 100, Math.hypot(x - 68, y - 48));
		return colour(x, y, h).map((v) => (v * (0.42 + 0.92 * light) + 255 * glint) * lamp) as Rgb;
	};
}

const LEATHER: Record<string, string> = { night: '#26252b', brown: '#8a4f28', red: '#6e1420', green: '#12402d' };
const METAL: Record<string, string[]> = {
	grey: ['#23272f', '#5d6573', '#aeb6c4'],
	gold: ['#7a5313', '#c0923a', '#f3d994'],
	amber: ['#6e2f14', '#b8663a', '#f2b48c'],
	violet: ['#1f1a4a', '#5546b8', '#b3a6ff']
};
const WOOD: Record<string, string[]> = { amber: ['#8a5a2a', '#c08a4c', '#dcae70'], brown: ['#2c170d', '#5a3420', '#7c4c30'], night: ['#0b0a0a', '#1d1a19', '#332d2a'] };
const SATIN: Record<string, string[]> = { violet: ['#170c4a', '#4a2fc8', '#8f7cff', '#d8d0ff'], blue: ['#03123f', '#0b45c8', '#4a93ff', '#cfe6ff'] };
const SKY: Record<string, string[]> = { violet: ['#07051c', '#24136e', '#6a3fe0', '#d08cff'], blue: ['#020818', '#0a2360', '#1c62d8', '#7fd0ff'] };

const PAINT: Record<string, (colour: string) => (x: number, y: number) => Rgb> = {
	leather(colour) {
		const base = rgb(LEATHER[colour]);
		// Pebbled: small round swellings with creases between them.
		const height = (x: number, y: number) => {
			const [u, v] = [x / 3.1 + fbm(x / 9, y / 9, 5, 2) * 1.6, y / 3.1 + fbm(x / 9, y / 9, 8, 2) * 1.6];
			const [one, two] = cells(u, v, 3);
			return smooth(0, 0.42, two - one) * 0.8 + fbm(x / 1.1, y / 1.1, 21, 2) * 0.22;
		};
		return lit(height, (x, y, h) => mix(base.map((v) => v * 0.55) as Rgb, base, 0.3 + 0.7 * h + (fbm(x / 22, y / 22, 31, 3) - 0.5) * 0.5), 0.62, 0.1);
	},
	metal(colour) {
		const colours = METAL[colour].map(rgb);
		return (x, y) => {
			// Brushed from side to side, with two bands of a window in it.
			const across = (x * 0.42 + y) / 150;
			const sheen = 0.36 + 0.46 * Math.exp(-(((across - 0.36) / 0.13) ** 2)) + 0.24 * Math.exp(-(((across - 0.86) / 0.1) ** 2)) - 0.16 * Math.exp(-(((across - 0.6) / 0.09) ** 2));
			const hair = (noise(x * 0.055, y * 3.1, 1) - 0.5) * 0.2 + (noise(x * 0.16 + 40, y * 6.3, 2) - 0.5) * 0.17;
			return ramp(colours, sheen + hair);
		};
	},
	wood(colour) {
		const colours = WOOD[colour].map(rgb);
		return (x, y) => {
			// A board from beside the heart of the tree, so its rings are long arches.
			const bend = (fbm(x / 34, y / 90, 12, 3) - 0.5) * 26;
			const ring = (Math.hypot((x - 66 + bend) * 1.0, (y - 190) * 0.17) + (fbm(x / 7, y / 60, 4, 2) - 0.5) * 3) / 4.6;
			const at = ring - Math.floor(ring);
			const late = smooth(0.35, 0.93, at) * (1 - smooth(0.93, 1, at));
			const fibre = (noise(x * 2.7, y * 0.09, 6) - 0.5) * 0.34 + (noise(x * 5.6, y * 0.22, 7) - 0.5) * 0.22;
			const pore = noise(x * 3.4, y * 0.16, 9) > 0.82 ? 0.16 : 0;
			const lamp = 1.1 - 0.42 * smooth(20, 105, Math.hypot(x - 70, y - 50));
			return ramp(colours, 0.74 - late * 0.5 + fibre - pore + (hash(Math.floor(ring), 0, 3) - 0.5) * 0.2).map((v) => v * lamp) as Rgb;
		};
	},
	satin(colour) {
		const colours = SATIN[colour].map(rgb);
		return (x, y) => {
			// Long soft folds that run down from the left.
			const [u, v] = [(x * 0.78 + y * 0.62) / 150, (y * 0.78 - x * 0.62) / 150];
			const sway = (fbm(u * 1.7 + 3, v * 1.7, 14, 3) - 0.5) * 1.5;
			const fold = Math.sin((v * 2.5 + sway + 0.12) * Math.PI * 2) * 0.62 + Math.sin((v * 5.1 - sway * 1.3 + u * 0.7) * Math.PI * 2) * 0.2;
			const rise = 0.5 + 0.5 * fold;
			const thread = (noise(x * 1.7, y * 6.5, 3) - 0.5) * 0.035;
			// Behind the eye it is a little deeper.
			const calm = 0.13 * (1 - smooth(8, 34, Math.hypot(x - 75, y - 75)));
			return ramp(colours, 0.08 + 0.62 * rise ** 1.7 + 0.2 * rise ** 9 + thread - calm);
		};
	},
	sky(colour) {
		const colours = SKY[colour].map(rgb);
		return (x, y) => {
			const [u, v] = [x / 46, y / 46];
			const warp = fbm(u + 7, v + 2, 40, 4);
			const cloud = fbm(u + warp * 1.9, v - warp * 1.4, 44, 6);
			// The band of the Milky Way goes from one corner to the other.
			const band = Math.exp(-((((x - y) * 0.7 + 6 + (warp - 0.5) * 46) / 34) ** 2));
			let dot = ramp(colours, smooth(0.24, 0.74, cloud) * (0.34 + 0.8 * band) + 0.06);
			const dust = smooth(0.52, 0.7, fbm(u * 1.8 + 20, v * 1.8, 60, 4)) * band;
			dot = dot.map((c) => c * (1 - dust * 0.4)) as Rgb;
			for (const [size, share, bright, seed] of [[2.1, 0.17, 0.72, 70], [6.4, 0.24, 1, 80], [17, 0.3, 1.25, 90]] as const) {
				const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
				if (hash(i, j, seed) > share * (size < 3 ? 0.35 + 0.9 * band : 1)) continue;
				const far = Math.hypot(x - (i + 0.25 + 0.5 * hash(i, j, seed + 1)) * size, y - (j + 0.25 + 0.5 * hash(i, j, seed + 2)) * size);
				const glow = Math.exp(-((far / (0.2 + size * 0.026)) ** 2)) * bright + (size > 10 ? Math.exp(-far / 1.1) * 0.35 : 0);
				dot = mix(dot, [238, 242, 255], clamp(glow * (0.45 + 0.55 * hash(i, j, seed + 3))));
			}
			return dot;
		};
	}
};


/** The dots of it, one after another. */
export function materialOf(style: string, colour: string, side: number): Buffer {
	const paint = PAINT[style](colour);
	const data = Buffer.alloc(side * side * 4, 255);
	for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
		// Four looks at each dot, or fine lines would flicker.
		const sum = [0, 0, 0];
		for (const [a, b] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) paint(((i + a) / side) * 150, ((j + b) / side) * 150).forEach((v, k) => (sum[k] += v));
		sum.forEach((v, k) => (data[(j * side + i) * 4 + k] = Math.max(0, Math.min(255, Math.round(v / 4)))));
	}
	return data;
}
