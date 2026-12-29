/**
 * The colours of somebody's own picture, for the paper behind it. Someone without a picture has paper
 * in the colours their seed gives them; with one, a banner should look as if it belonged to the face.
 */

/** The five colours of a sheet, as marble.ts wants them: its field, its shade, its light, a second colour, and the warmth at the heart. */
export type Dye = readonly [string, string, string, string, string];

/* OKLab, where colours lie as far apart as they look. */
interface Lab {
	l: number;
	a: number;
	b: number;
}
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
function toLab(red: number, green: number, blue: number): Lab {
	const [r, g, b] = [linear(red / 255), linear(green / 255), linear(blue / 255)];
	const [l, m, s] = [Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)];
	return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s };
}
function toHex({ l, a, b }: Lab): string {
	// What no screen can show loses colour until one can.
	for (let share = 1; ; share *= 0.94) {
		const [x, y] = [a * share, b * share];
		const [p, q, r] = [(l + 0.3963377774 * x + 0.2158037573 * y) ** 3, (l - 0.1055613458 * x - 0.0638541728 * y) ** 3, (l - 0.0894841775 * x - 1.291485548 * y) ** 3];
		const rgb = [4.0767416621 * p - 3.3077115913 * q + 0.2309699292 * r, -1.2684380046 * p + 2.6097574011 * q - 0.3413193965 * r, -0.0041960863 * p - 0.7034186147 * q + 1.707614701 * r];
		if (share < 0.02 || rgb.every((v) => v > -0.002 && v < 1.002)) return `#${rgb.map((v) => Math.round(255 * gamma(Math.min(1, Math.max(0, v)))).toString(16).padStart(2, '0')).join('')}`;
	}
}
/** So far on the way from one colour to another, without the grey that lies between most of them on a screen. */
export function onTheWay(from: string, to: string, share: number): string {
	const [p, q] = [from, to].map((hex) => toLab(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)));
	const mix = (x: number, y: number) => x + (y - x) * share;
	return toHex({ l: mix(p.l, q.l), a: mix(p.a, q.a), b: mix(p.b, q.b) });
}
/** The same colour, bright enough to draw with on black, and as full as the app's own inks. A grey stays one. */
export function vivid(hex: string): string {
	const { l, a, b } = toLab(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16));
	const c = Math.hypot(a, b);
	const share = c < 0.025 ? 1 : Math.max(c, 0.17) / c;
	return toHex({ l: clamp(l, 0.66, 0.8), a: a * share, b: b * share });
}
/** The same colour as deep as cloth is dyed. With `sunny`, yellow and orange stay as light as they have to be not to turn into brown. */
export function rich(hex: string, deep = 0.5, sunny = false): string {
	const { a, b } = toLab(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16));
	const c = Math.hypot(a, b);
	const share = c < 0.025 ? 1 : Math.max(c, 0.21) / c;
	// Yellow lies at 90 degrees or so.
	const l = deep + (sunny && c >= 0.025 ? 0.3 * Math.max(0, Math.cos(Math.atan2(b, a) - 1.48)) ** 2 : 0);
	return toHex({ l, a: a * share, b: b * share });
}
const colour = ({ a, b }: Lab) => Math.hypot(a, b);
/** Two shades of one colour are nearer to each other than two colours. */
const apart = (p: Lab, q: Lab) => Math.hypot((p.l - q.l) * 0.7, p.a - q.a, p.b - q.b);
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

interface Patch extends Lab {
	weight: number;
}

/** What is in a square picture, the most conspicuous first. */
function patches(pixels: ArrayLike<number>, side: number): Patch[] {
	const bins = new Map<string, Patch>();
	let all = 0;
	for (let i = 0; i < side * side; i++) {
		if (pixels[i * 4 + 3] < 128) continue;
		// It is seen as a circle, so its corners are not seen, and what is in the middle is what it is of.
		const from = Math.hypot(((i % side) + 0.5) / side - 0.5, (Math.floor(i / side) + 0.5) / side - 0.5) * 2;
		if (from > 1) continue;
		const lab = toLab(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]);
		// The eye goes to colour before grey, and takes plain black and white for what is behind.
		const weight = (1 - 0.55 * from * from) * (0.22 + Math.min(1, colour(lab) / 0.16)) * (lab.l < 0.14 || lab.l > 0.95 ? 0.35 : 1);
		const key = `${Math.round(lab.l * 8)} ${Math.round(lab.a * 20)} ${Math.round(lab.b * 20)}`;
		const bin = bins.get(key) ?? { l: 0, a: 0, b: 0, weight: 0 };
		bins.set(key, blend(bin, { ...lab, weight }));
		all += weight;
	}
	const found: Patch[] = [];
	for (const bin of [...bins.values()].sort((p, q) => q.weight - p.weight)) {
		const near = found.map((patch, i) => ({ i, far: apart(patch, bin) })).sort((p, q) => p.far - q.far)[0];
		if (near && near.far < 0.1) found[near.i] = blend(found[near.i], bin);
		else found.push(bin);
	}
	return found.filter((patch) => patch.weight > all * 0.012).sort((p, q) => q.weight - p.weight);
}
function blend(p: Patch, q: Patch): Patch {
	const weight = p.weight + q.weight;
	const mix = (x: number, y: number) => (x * p.weight + y * q.weight) / weight;
	return { l: mix(p.l, q.l), a: mix(p.a, q.a), b: mix(p.b, q.b), weight };
}

/** Another shade of the same colour, `turn` degrees round. */
function shift({ l, a, b }: Lab, to: number, share: number, turn = 0): Lab {
	const [sin, cos] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
	return { l: to ?? l, a: (a * cos - b * sin) * share, b: (a * sin + b * cos) * share };
}

/**
 * The dye for a square picture: RGBA, `side` by `side`. What takes up most of the eye is the field, and
 * the others follow by weight, each in the part its lightness fits. What the picture has no colour for
 * is made out of those it has. Null when there is nothing to be seen on it.
 */
export function dyeFrom(pixels: ArrayLike<number>, side: number): Dye | null {
	const found = patches(pixels, side);
	const field = found[0];
	if (!field) return null;
	const left = new Set<Patch>(found.slice(1));
	const take = (fits: (patch: Patch) => boolean, worth: (patch: Patch) => number = (patch) => patch.weight): Lab | undefined => {
		const best = [...left].filter(fits).sort((p, q) => worth(q) - worth(p))[0];
		left.delete(best);
		return best;
	};
	const shade = take((p) => p.l < field.l - 0.12) ?? shift(field, field.l * 0.5, 0.9);
	const light = take((p) => p.l > field.l + 0.1) ?? shift(field, field.l + (0.96 - field.l) * 0.5, 0.8);
	const far = (p: Lab) => Math.min(...[field, shade, light].map((other) => apart(p, other)));
	const tint = take((p) => far(p) > 0.08, (p) => p.weight * (0.3 + far(p) * 3)) ?? shift(light, light.l, 1.1, 26);
	const warm = take((p) => colour(p) > 0.05, (p) => colour(p) * Math.sqrt(p.weight)) ?? shift(tint, tint.l + (0.95 - tint.l) * 0.4, 0.95, -14);

	const middle = clamp(field.l, 0.34, 0.78);
	/** Paper is lit from behind, so a colour on it is a little stronger, and a grey stays one. */
	const lay = (p: Lab, low: number, high: number) => {
		const c = colour(p);
		const share = c < 0.018 ? 0 : Math.min(0.26, c * 1.18 + 0.01) / c;
		return toHex({ l: clamp(p.l, low, high), a: p.a * share, b: p.b * share });
	};
	return [lay(field, middle, middle), lay(shade, 0.15, middle - 0.1), lay(light, Math.max(0.62, middle + 0.1), 0.93), lay(tint, 0.5, 0.9), lay(warm, 0.58, 0.9)];
}

/*
 * It is kept in the address of the picture, `…/face.jpg?c=<five colours>`. So it is there wherever the
 * picture is, from the first moment, and nobody has to look for it.
 */
export const withDye = (url: string, dye: Dye | null): string => (dye ? `${url.split('?')[0]}?c=${packed(dye)}` : url);
export function dyeIn(url: string | null | undefined): Dye | null {
	return unpacked(/\?c=([0-9a-f]{30})$/.exec(url ?? '')?.[1]);
}
export const packed = (dye: Dye): string => dye.map((hex) => hex.slice(1)).join('');
export function unpacked(text: unknown): Dye | null {
	return typeof text === 'string' && /^[0-9a-f]{30}$/.test(text) ? (text.match(/.{6}/g)!.map((hex) => `#${hex}`) as unknown as Dye) : null;
}
