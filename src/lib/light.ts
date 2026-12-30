import { cloth } from './cloth';
import type { Dye } from './dye';
import { quiet } from './marble';

/**
 * The light behind a page: five colours from where it dies away into the page to where it is hottest.
 * Each part of the app has its own, a book's page takes it from the cover, and a reader's from the
 * sheet that was drawn for them. The app's own go from blue by way of violet to purple, and end before pink.
 */
export type Mood = readonly [string, string, string, string, string];

export const MOODS = {
	dawn: ['#1b24a0', '#4a5ff0', '#8a7cff', '#b89aff', '#b07cff'],
	day: ['#0b3aa0', '#1f7fe0', '#5f8cff', '#a99cff', '#9a7cff'],
	dusk: ['#101a9c', '#2c48e0', '#6f4cf5', '#a86cff', '#b56cf5'],
	night: ['#150f58', '#3f30c8', '#7a5cf0', '#ab86ff', '#a25cf0'],
	books: ['#08286a', '#1f5fd4', '#5f7cf5', '#a89cff', '#9a78ff'],
	diary: ['#1a1a78', '#4a40d0', '#8a70f8', '#bc98ff', '#b070f8'],
	shelf: ['#04304f', '#0f6a98', '#3f9ce8', '#8f9cff', '#8f74ff'],
	lists: ['#2a1a80', '#5c34d8', '#9a6cff', '#c49aff', '#b868f5'],
	essays: ['#1a1466', '#4338c8', '#8068f8', '#b094ff', '#9c70f5'],
	people: ['#201a80', '#4a48d8', '#7f7cff', '#b49cff', '#a878ff']
} satisfies Record<string, Mood>;

/** The front page keeps the hours of whoever is looking at it. */
export const hourly = (hour: number): Mood => MOODS[hour < 5 || hour >= 21 ? 'night' : hour < 10 ? 'dawn' : hour < 16 ? 'day' : 'dusk'];

type Rgb = [number, number, number];
export const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
function toHsl([r, g, b]: Rgb): Rgb {
	[r, g, b] = [r / 255, g / 255, b / 255];
	const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
	const [l, d] = [(high + low) / 2, high - low];
	if (!d) return [0, 0, l];
	const h = high === r ? (g - b) / d + (g < b ? 6 : 0) : high === g ? (b - r) / d + 2 : (r - g) / d + 4;
	return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
/** Hue in degrees, the other two from 0 to 1. */
export const hslOf = (hex: string): Rgb => toHsl(parse(hex));
export function hsl(h: number, s: number, l: number): string {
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

/** A colour as bright as that, 0 to 1 each. The lightness it takes is found by halving. */
function shine(h: number, s: number, wanted: number): number[] {
	const at = (l: number) => parse(hsl(h, s, l));
	let [low, high] = [0, 1];
	for (let n = 0; n < 12; n++) {
		const middle = (low + high) / 2;
		if (luminance(at(middle)) < wanted) low = middle;
		else high = middle;
	}
	return at(low).map((v) => v / 255);
}

/**
 * Shader numbers. On black a colour keeps its strength and loses its light, or it would turn to mud:
 * yellows, which only a cover has, go to orange. On paper it is thinned with white.
 */
export const channels = (mood: Mood, light: boolean, ceiling = CEILING, vivid = [0.62, 0.84]): number[] =>
	mood.flatMap((hex, i) => {
		const [h, s] = toHsl(parse(hex));
		const hue = h > 14 && h < 70 ? 11 + (h - 14) * 0.24 : h;
		const full = s < 0.08 ? s : light ? Math.max(s, 0.6) : Math.min(vivid[1], Math.max(s, vivid[0]));
		return shine(light ? h : hue, full, light ? FLOOR[i] : Math.min(ceiling[i], luminance(parse(hex))));
	});

/**
 * The same for colours that a reader chose. Those may be dull, dark or pale, and are kept so as far as
 * the words over them can still be read.
 */
export const asChosen = (mood: Mood, light: boolean): number[] =>
	mood.flatMap((hex, i) => {
		const [h, s, l] = toHsl(parse(hex));
		// Of dark colours yellow is the one that turns to mud, so it leans towards amber.
		const hue = !light && h > 14 && h < 75 ? h - 8 * Math.sin((Math.PI * (h - 14)) / 61) : h;
		const wanted = light ? FLOOR[i] + (0.97 - FLOOR[i]) * Math.max(0, (l - 0.7) / 0.3) : 0.066 * Math.min(1, luminance(parse(hex)) / 0.32) ** 0.75;
		return shine(hue, light ? s : 1 - Math.max(0, 1 - s) ** 1.8, wanted);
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
	// The second colour is the next one towards the blue of everything else.
	return between(main, [main[0] + (main[0] < 245 ? 38 : -38), main[1], 0.5]);
}
/** The coolest of some colours and the warmest. Null when all of them are grey. */
function ofColours(all: readonly string[]): Mood | null {
	const found = all.map((hex) => toHsl(parse(hex))).filter(([, s]) => s > 0.12).sort((a, b) => warmth(b) - warmth(a));
	return found.length ? between(found[found.length - 1], found[0]) : null;
}
export const fromSeed = (seed: string): Mood => ofColours(quiet(seed))!;
/** A picture in black and white gives a light like it. */
export const fromDye = (dye: Dye): Mood => ofColours(dye) ?? ['#1d1d1f', '#454548', '#88888b', '#bebec0', '#dcdcdd'];

export interface Lit {
	mood: Mood;
	/** 0 to 1: a page that is read gets less of it than one that is browsed. */
	strength: number;
	/** A picture that knows better, once it has been looked at. */
	cover?: string | null;
	/** It belongs to what the page shows: a book, somebody, an essay. */
	own?: boolean;
	/** A reader chose it, and it is shown as it is. */
	chosen?: boolean;
}

/** Which light a page stands in, from its address and what it shows. `dyeOf` knows the colours of a reader's picture. */
export function lightOf(route: string | null, data: Record<string, any>, hour: number, dyeOf: (picture: string | null | undefined) => Dye | null | undefined = () => null): Lit {
	const whose = (person: Record<string, any>) => {
		const dye = dyeOf(person.avatarUrl);
		return dye ? fromDye(dye) : fromSeed(person.avatarSeed || person.userId);
	};
	const book = route === '/book/[olid]' ? data.book : route === '/[username]/book/[olid]' ? data.log : null;
	if (book) return { mood: fromTitle(book.title), strength: 1, cover: book.cover ?? book.coverUrl, own: true };
	if (route === '/[username]' && data.profile) return { mood: whose(data.profile), strength: 0.8, own: true };
	if (route === '/[username]/[slug]' && data.essay?.cover?.colors?.length === 5) return { mood: data.essay.cover.colors, strength: 0.7, own: true };
	if (route === '/[username]/[slug]' && data.essay) return { mood: whose(data.essay.author), strength: 0.6, own: true };
	switch (route) {
		case '/':
			return { mood: hourly(hour), strength: 1 };
		case '/books':
		case '/author/[id]':
			return { mood: MOODS.books, strength: 1 };
		case '/search':
			return { mood: MOODS.night, strength: 0.9 };
		case '/diary':
		case '/stats':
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
		case '/messages':
			return { mood: MOODS.people, strength: 0.9 };
		case '/messages/[id]':
			return { mood: MOODS.people, strength: 0.45 };
		case '/developers/[part]':
			return { mood: { diary: MOODS.diary, shelf: MOODS.shelf, essays: MOODS.essays, lists: MOODS.lists, people: MOODS.people, public: MOODS.books }[data.part as string] ?? MOODS.night, strength: 0.8 };
		case '/keys':
		case '/developers/keys':
		case '/developers/basics':
		case '/developers/examples':
			return { mood: MOODS.night, strength: 0.8 };
		case '/year/[year]':
		case '/[username]/year/[year]':
		case '/about':
		case '/app':
		case '/developers':
			return { mood: MOODS.dusk, strength: 1 };
		default:
			return { mood: MOODS.night, strength: 0.6 };
	}
}
