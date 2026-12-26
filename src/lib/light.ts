import { cloth } from './cloth';
import { inks } from './marble';

/**
 * The light behind a page: five colours from where it dies away into the page to where it is hottest.
 * Each part of the app has its own, a book's page takes it from the cover, and a reader's from the
 * sheet that was drawn for them.
 */
export type Mood = readonly [string, string, string, string, string];

export const MOODS = {
	dawn: ['#1b24a0', '#4a5ff0', '#c070c8', '#f58a90', '#f0905a'],
	day: ['#0b3aa0', '#1f7fe0', '#3fb4c8', '#f09a6a', '#f0823c'],
	dusk: ['#101a9c', '#2450e0', '#9a5fd0', '#ee6f6a', '#f08a3c'],
	night: ['#150f58', '#4434b8', '#8f93e6', '#dba6cf', '#c4607e'],
	books: ['#08286a', '#1f66c4', '#7cc3d6', '#f1dba8', '#e6935a'],
	diary: ['#2b1a64', '#6a4bb0', '#d596ac', '#f3cc8a', '#e79c3e'],
	shelf: ['#04383f', '#14786a', '#8ccfae', '#ece2a4', '#dcae58'],
	lists: ['#3b1450', '#93386e', '#ee9f8c', '#f6cc98', '#e8793e'],
	essays: ['#1a1466', '#4b3dc4', '#b0a2f0', '#f3bccd', '#e0708c'],
	people: ['#3a1450', '#8a3f94', '#e79ab4', '#f8c9a8', '#e8805e']
} satisfies Record<string, Mood>;

/** The front page keeps the hours of whoever is looking at it. */
export const hourly = (hour: number): Mood => MOODS[hour < 5 || hour >= 21 ? 'night' : hour < 10 ? 'dawn' : hour < 16 ? 'day' : 'dusk'];

type Rgb = [number, number, number];
const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
function toHsl([r, g, b]: Rgb): Rgb {
	[r, g, b] = [r / 255, g / 255, b / 255];
	const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
	const [l, d] = [(high + low) / 2, high - low];
	if (!d) return [0, 0, l];
	const h = high === r ? (g - b) / d + (g < b ? 6 : 0) : high === g ? (b - r) / d + 2 : (r - g) / d + 4;
	return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
function hsl(h: number, s: number, l: number): string {
	const f = (n: number) => {
		const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
		return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
	};
	return `#${f(0)}${f(8)}${f(4)}`;
}

const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
/** How bright a colour looks, as contrast is reckoned. */
export const luminance = ([r, g, b]: Rgb) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** As bright as each step may be on black, so that grey words over it can still be read. */
const CEILING = [0.012, 0.034, 0.044, 0.05, 0.064];
/** And as dark as it may be on paper. */
const FLOOR = [0.93, 0.85, 0.83, 0.83, 0.79];

/**
 * Shader numbers. On black a colour keeps its strength and loses its light, or it would turn to mud:
 * yellows go to orange, as embers do. On paper it is thinned with white.
 */
export const channels = (mood: Mood, light: boolean, ceiling = CEILING, vivid = [0.78, 1]): number[] =>
	mood.flatMap((hex, i) => {
		const [h, s] = toHsl(parse(hex));
		const hue = h > 14 && h < 70 ? 11 + (h - 14) * 0.24 : h;
		const at = (l: number) => parse(hsl(light ? h : hue, s < 0.08 ? s : light ? Math.max(s, 0.6) : Math.min(vivid[1], Math.max(s, vivid[0])), l));
		// The lightness that lands on the wanted brightness, found by halving.
		const wanted = light ? FLOOR[i] : Math.min(ceiling[i], luminance(parse(hex)));
		let [low, high] = [0, 1];
		for (let n = 0; n < 12; n++) {
			const middle = (low + high) / 2;
			if (luminance(at(middle)) < wanted) low = middle;
			else high = middle;
		}
		return at(low).map((v) => v / 255);
	});

/** Two colours made into a light. The second is the hot end; one alone leans towards its neighbour. */
function between([h, s]: Rgb, [h2, s2]: Rgb): Mood {
	const [a, b] = [Math.min(0.85, Math.max(0.35, s)), Math.min(0.85, Math.max(0.4, s2))];
	return [hsl(h, a, 0.2), hsl(h, a, 0.44), hsl(h, a * 0.7, 0.72), hsl(h2, b, 0.74), hsl(h2, b, 0.58)];
}

/** The warm one goes to the hot end and the cool one fades out, the way light does it. */
const warmth = ([h]: Rgb) => Math.cos(((h - 35) * Math.PI) / 180);

/** What a picture is mostly coloured, as a light. Null when it is as good as grey. */
export function fromPixels(pixels: ArrayLike<number>): Mood | null {
	const bins = Array.from({ length: 24 }, () => ({ weight: 0, x: 0, y: 0, s: 0 }));
	for (let i = 0; i < pixels.length; i += 4) {
		const [h, s, l] = toHsl([pixels[i], pixels[i + 1], pixels[i + 2]]);
		// Vivid counts for more than pale, and near black or white for nothing.
		const weight = s * s * Math.max(0, 1 - Math.abs(2 * l - 1) ** 3);
		if (s < 0.15) continue;
		const bin = bins[Math.floor(h / 15) % 24];
		const angle = (h * Math.PI) / 180;
		bin.weight += weight;
		bin.x += weight * Math.cos(angle);
		bin.y += weight * Math.sin(angle);
		bin.s += weight * s;
	}
	const found = bins
		.filter((b) => b.weight > pixels.length / 4 / 150)
		.sort((a, b) => b.weight - a.weight)
		.map((b): Rgb => [((Math.atan2(b.y, b.x) * 180) / Math.PI + 360) % 360, b.s / b.weight, 0.5]);
	if (!found.length) return null;
	const [first] = found;
	const apart = (h: number) => Math.min(Math.abs(h - first[0]), 360 - Math.abs(h - first[0]));
	const second = found.find((c) => apart(c[0]) > 35) ?? [first[0] + 32, first[1], 0.5];
	return warmth(first) > warmth(second) ? between(second, first) : between(first, second);
}

export function fromTitle(title: string): Mood {
	const { paper, ink } = cloth(title);
	const [a, b] = [toHsl(parse(paper)), toHsl(parse(ink))];
	const main = a[1] > b[1] ? a : b;
	return between(main, [main[0] + 38, main[1], 0.5]);
}
export function fromSeed(seed: string): Mood {
	const colours = inks(seed).map((hex) => toHsl(parse(hex))).filter(([, s]) => s > 0.12).sort((a, b) => warmth(b) - warmth(a));
	return between(colours[colours.length - 1], colours[0]);
}

const covers = new Map<string, Mood | null>();
/** Reads a cover's colours in the browser. Open Library lets other sites look at its pixels. */
export function fromCover(src: string): Promise<Mood | null> {
	const known = covers.get(src);
	if (known !== undefined) return Promise.resolve(known);
	return new Promise((resolve) => {
		const done = (mood: Mood | null) => (covers.set(src, mood), resolve(mood));
		const image = new Image();
		image.crossOrigin = 'anonymous';
		image.onerror = () => done(null);
		image.onload = () => {
			try {
				const canvas = document.createElement('canvas');
				[canvas.width, canvas.height] = [24, 36];
				const paint = canvas.getContext('2d', { willReadFrequently: true })!;
				paint.drawImage(image, 0, 0, 24, 36);
				done(image.naturalWidth < 5 ? null : fromPixels(paint.getImageData(0, 0, 24, 36).data));
			} catch {
				done(null);
			}
		};
		image.src = src;
	});
}

export interface Lit {
	mood: Mood;
	/** 0 to 1: a page that is read gets less of it than one that is browsed. */
	strength: number;
	/** A picture that knows better, once it has been looked at. */
	cover?: string | null;
}

/** Which light a page stands in, from its address and what it shows. */
export function lightOf(route: string | null, data: Record<string, any>, hour: number): Lit {
	const book = route === '/book/[olid]' ? data.book : route === '/[username]/book/[olid]' ? data.log : null;
	if (book) return { mood: fromTitle(book.title), strength: 1, cover: book.cover ?? book.coverUrl };
	if (route === '/[username]' && data.profile) return { mood: fromSeed(data.profile.avatarSeed || data.profile.userId), strength: 0.8 };
	if (route === '/[username]/[slug]' && data.essay?.cover?.colors?.length === 5) return { mood: data.essay.cover.colors, strength: 0.7 };
	if (route === '/[username]/[slug]' && data.essay) return { mood: fromSeed(data.essay.author.avatarSeed || data.essay.author.userId), strength: 0.6 };
	switch (route) {
		case '/':
			return { mood: hourly(hour), strength: 1 };
		case '/books':
		case '/author/[id]':
			return { mood: MOODS.books, strength: 1 };
		case '/search':
			return { mood: MOODS.night, strength: 0.9 };
		case '/diary':
			return { mood: MOODS.diary, strength: 1 };
		case '/shelf':
			return { mood: MOODS.shelf, strength: 1 };
		case '/lists':
		case '/lists/new':
		case '/lists/[slug]/edit':
		case '/[username]/list/[slug]':
			return { mood: MOODS.lists, strength: 0.9 };
		case '/write':
		case '/saved':
		case '/tag/[tag]':
			return { mood: MOODS.essays, strength: 0.9 };
		case '/write/new':
		case '/write/[id]':
			return { mood: MOODS.essays, strength: 0.4 };
		case '/notifications':
			return { mood: MOODS.people, strength: 0.9 };
		case '/developers/[part]':
			return { mood: { diary: MOODS.diary, shelf: MOODS.shelf, essays: MOODS.essays, lists: MOODS.lists, people: MOODS.people, public: MOODS.books }[data.part as string] ?? MOODS.night, strength: 0.8 };
		case '/keys':
		case '/developers/keys':
		case '/developers/basics':
		case '/developers/examples':
			return { mood: MOODS.night, strength: 0.8 };
		case '/about':
		case '/app':
		case '/developers':
			return { mood: MOODS.dusk, strength: 1 };
		default:
			return { mood: MOODS.night, strength: 0.6 };
	}
}
