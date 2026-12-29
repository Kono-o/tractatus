import { cloth } from './cloth';
import letters from './letters.json';
import { luminance } from './light';

/**
 * The back of a book, made out of its front: the picture goes on round the edge, and what is printed on
 * it takes its colours from there too. Without a picture it is bound in the same cloth as its front.
 * `drawBack` decides where everything goes. Spine.svelte draws that on the page and server/og.ts on a picture.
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
export const EDGE = 0.09;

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

/* ── How it is made ─────────────────────────────────────────────────────── */

/** The faces it can be lettered in. How wide their letters are is in letters.json. */
export type Face = keyof typeof letters;
export const FACES: Record<Face, { family: string; weight: number }> = {
	serif: { family: 'Newsreader Variable', weight: 500 },
	sans: { family: 'Instrument Sans Variable', weight: 560 },
	narrow: { family: 'Barlow Condensed', weight: 600 },
	didone: { family: 'Bodoni Moda', weight: 600 },
	round: { family: 'Jost', weight: 500 },
	slab: { family: 'Zilla Slab', weight: 600 },
	old: { family: 'EB Garamond', weight: 500 },
	fat: { family: 'Abril Fatface', weight: 400 }
};
/** From the middle of a line down to what its letters stand on, in ems. */
export const footing = (face: Face, capitals: boolean) => (capitals ? letters[face].cap : (letters[face].cap + letters[face].small) / 2) / 2000;

/** How long it is when it is set, in ems. */
export function measure(text: string, face: Face, track = 0): number {
	const { widths } = letters[face];
	let sum = 0;
	for (const ch of text.normalize('NFD')) {
		const at = ch.charCodeAt(0);
		if (at >= 0x300 && at < 0x370) continue;
		sum += (at >= 32 && at < 127 ? widths[at - 32] : at > 0x2e7f ? 1000 : at > 0x36f ? 680 : widths[14 + 32]) / 1000 + track;
	}
	return Math.max(0, sum - track);
}

/** Each is a way to make one. What needs the picture on the front is only for books that have one. */
const PICTURED = ['wrap', 'inlay'] as const;
const PRINTED = ['ribs', 'label', 'zones', 'split', 'rail', 'series', 'block', 'foil', 'weave', 'stack', 'frame', 'plain'] as const;
export type Look = (typeof PICTURED)[number] | (typeof PRINTED)[number];
export const LOOKS: readonly Look[] = [...PICTURED, ...PRINTED];
/** Which faces suit which. */
const SET_IN: Record<Look, readonly Face[]> = {
	wrap: ['sans', 'narrow', 'serif', 'round', 'slab', 'didone'], inlay: ['round', 'serif', 'narrow', 'old', 'slab'], ribs: ['old', 'didone', 'serif'], label: ['slab', 'old', 'serif', 'didone'],
	zones: ['round', 'sans', 'slab'], split: ['narrow', 'round', 'didone', 'sans'], rail: ['sans', 'round', 'narrow', 'serif'], series: ['old', 'serif', 'round', 'didone'],
	block: ['fat', 'narrow', 'sans', 'slab'], foil: ['didone', 'old', 'serif'], weave: ['slab', 'fat', 'round', 'serif'], stack: ['narrow', 'narrow', 'fat', 'slab'], frame: ['old', 'didone', 'slab', 'round'],
	plain: ['fat', 'serif', 'didone', 'narrow', 'sans']
};
/** These are said in capitals now and then, or always. */
const CAPITALS: Partial<Record<Look, number>> = { block: 1, stack: 0.7, foil: 0.4, frame: 0.4, ribs: 0.35, split: 0.35, zones: 0.2, plain: 0.25 };

export interface Dress {
	/** With a picture on its front, and without. */
	look: Look;
	bare: Look;
	/** How tall it is among others, 0.8 to 1. */
	tall: number;
	/** 0 to 1, for whatever else is to be different. */
	luck: number;
}
/** A title is always dressed alike. */
function chances(title: string) {
	let hash = 7;
	for (const ch of title) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x01000193);
	return (n: number) => {
		let x = hash ^ Math.imul(n + 1, 0x9e3779b1);
		x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
		x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
		return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32;
	};
}
const pick = <T>(of: readonly T[], chance: number) => of[Math.floor(chance * of.length)];
export function dress(title: string): Dress {
	const next = chances(title);
	const bare = pick(PRINTED, next(2));
	return { look: next(1) < 0.3 ? pick(PICTURED, next(5)) : bare, bare, tall: 0.8 + next(3) * 0.2, luck: next(4) };
}

/* ── What is on it ──────────────────────────────────────────────────────── */

/** What there is room for on a back: the title without what comes after a colon, and not too much of it. */
export function lettering(title: string, most = 42): string {
	const main = title.replace(/^[\s.…“"']+/, '').split(/[:;(\[]| - | – /)[0].trim() || title;
	if (main.length <= most) return main;
	return main.slice(0, most + 1).replace(/\s+\S*$/, '').replace(/(\s+(the|of|and|a|an|as|to|in|on|for|with|by|or|y|de|del|la|el|und|der|die|das|zur?|et|le|les))+$/i, '');
}
/** Longer than any title that is not a sentence. */
const WHOLE = 130;
/** The one who wrote it, whole and by the last name alone. Of several, the first. */
export function byline(author: string | null | undefined): string[] {
	const one = (author ?? '').split(/,(?! ?(?:Jr|Sr))| and | & |;/)[0].replace(/\(.*?\)/g, '').trim();
	if (!one) return [];
	const words = one.split(/\s+/);
	const [last] = /^(.*\s)?((?:(?:van|von|de|der|den|del|della|di|da|du|la|le|ten|ter)\s+)*\S+)$/i.exec(one.replace(/,? (Jr|Sr|I{2,3})\.?$/, ''))?.slice(2) ?? [];
	return words.length > 1 && last ? [one, last] : [one];
}

/** Measured in the unit it is asked in, from the head and from the left of a book that stands. */
export interface Shape {
	x: number;
	y: number;
	w: number;
	h: number;
	fill: string;
	round?: number;
	/** Only its outline, so thick. */
	line?: number;
	opacity?: number;
	/** Turned on its corner. */
	turned?: boolean;
}
export interface Line {
	text: string;
	/** Its middle. */
	x: number;
	y: number;
	size: number;
	/** How long it is. */
	long: number;
	face: Face;
	track: number;
	fill: string;
	/** From left to right, and not from head to foot. */
	across?: boolean;
	capitals: boolean;
	of: 'title' | 'author';
}
export interface Back {
	paper: string;
	/** The edge of the front drawn out over all of it with a veil over that, or a piece of the front. */
	art: { whole: true; veil: number } | { whole: false; y: number; h: number } | null;
	shapes: Shape[];
	lines: Line[];
}

const parts = (of: string): Rgb => [1, 3, 5].map((i) => parseInt(of.slice(i, i + 2), 16)) as Rgb;
const mix = (a: string, b: string, share: number) => { const [x, y] = [parts(a), parts(b)]; return hex(x.map((v, i) => v + (y[i] - v) * share) as Rgb); };
/** That colour, or what can be read there when it cannot. */
const legible = (ink: string, on: string) => (contrast(parts(ink), parts(on)) >= 4.5 ? ink : hex(readable(parts(on))));

interface Setting { face: Face; fill: string; capitals?: boolean; track?: number; /** Of the room across, how much a single line may take. */ share?: number; /** The largest it may be. */ most?: number }
interface Room { from: number; to: number; left: number; right: number }

/** Every way to break it into so many lines, and of those the one that is most even. */
function broken(text: string, rows: number, long: (line: string) => number): string[] | null {
	const words = text.split(/\s+/);
	if (words.length < rows) return null;
	let best: string[] | null = null;
	let least = Infinity;
	const go = (at: number, left: number, sofar: string[]) => {
		if (left === 1) {
			const lines = [...sofar, words.slice(at).join(' ')];
			const most = Math.max(...lines.map(long));
			if (most < least) [least, best] = [most, lines];
			return;
		}
		for (let i = at + 1; i <= words.length - left + 1; i++) go(i, left - 1, [...sofar, words.slice(at, i).join(' ')]);
	};
	go(0, rows, []);
	return best;
}

/** As large as it can be along a room, over one line or two or three. */
function along(text: string, long: number, wide: number, { face, capitals = false, track = capitals ? 0.05 : 0, share = 0.62, most = Infinity }: Setting): { size: number; rows: string[]; long: number } {
	const said = capitals ? text.toUpperCase() : text;
	const of = (line: string) => measure(line, face, track);
	let best = { size: 0, rows: [said], long: 0 };
	for (const n of [1, 2, 3]) {
		const rows = broken(said, n, of);
		if (!rows) break;
		const reach = Math.max(...rows.map(of));
		const size = Math.min(most, long / reach, n === 1 ? wide * share : (wide * 0.88) / (n * 1.04));
		// One line is best, unless more of them can be a good deal larger.
		if (size > best.size * 1.18) best = { size, rows, long: reach * size };
	}
	return best;
}

/**
 * The back of a book that is `w` thick and `h` long. Nothing on it runs over an edge or into something
 * else. Letters are no smaller than `least`, but where a title would lose words the author goes first, and
 * then it is set smaller. `flat` is for
 * one that lies, where nothing can be set across.
 */
export function drawBack(book: Making): Back {
	const { back, said } = made(book, false);
	return said ? back : made(book, true).back;
}
interface Making { title: string; author?: string | null; skin: Skin; pictured?: boolean; w: number; h: number; least?: number; flat?: boolean; plain?: boolean }
/** `said` is whether the title is on it as it should be. `slim` is the way for those too thin for their own: narrow letters over all of its length. */
function made({ title, author, skin, pictured = false, w, h, least = 6.4, flat = false, plain = false }: Making, slim: boolean): { back: Back; said: boolean } {
	const { look: wanted, bare } = dress(title);
	const next = chances(title);
	const [luck, other, third] = [next(6), next(7), next(8)];
	let look = pictured ? wanted : bare;
	const face = slim ? 'narrow' : pick(SET_IN[look], next(9));
	const capitals = !slim && next(10) < (CAPITALS[look] ?? 0);
	let complete = plain;
	const names = byline(author);
	const dark = luminance(parts(skin.paper)) < 0.3;
	let { paper, ink, band, print } = skin;
	const shapes: Shape[] = [];
	const lines: Line[] = [];
	let art: Back['art'] = null;
	const at = (n: number) => n * h;
	/** A hairline, that is still there when the book is small. */
	const hair = Math.max(0.6, Math.min(w * 0.04, h * 0.006));
	const bar = (y: number, tall: number, fill: string, more: Partial<Shape> = {}) => shapes.push({ x: 0, y, w, h: tall, fill, ...more });
	const across = (y: number, fill: string, thick = hair) => bar(y - thick / 2, thick, fill);
	const whole = (from: number, to: number, left = 0, right = w): Room => ({ from: at(from), to: at(to), left, right });

	const put = (text: string, of: Line['of'], x: number, y: number, size: number, long: number, { face, fill, capitals = false, track = capitals ? 0.05 : 0 }: Setting, over = false) =>
		lines.push({ text, of, x, y, size, long, face, track, fill, capitals, ...(over && { across: true }) });
	/** Rows of a title, side by side, with their middle at `y`. The first is on the right, as they are read. */
	const lay = (rows: string[], of: Line['of'], x: number, y: number, size: number, how: Setting) =>
		rows.forEach((row, i) => put(row, of, x + ((rows.length - 1) / 2 - i) * size * 1.04, y, size, measure(row, how.face, how.track ?? (how.capitals ? 0.05 : 0)) * size, how));

	/** The title in a room. False when there is no room to read it in. */
	const titled = ({ from, to, left, right }: Room, how: Setting, place = 0.5): boolean => {
		if (plain) return true;
		for (const most of [WHOLE, 60, 34, 24, 15]) {
			const words = lettering(title, most);
			const { size, rows, long } = along(words, to - from, right - left, how);
			// On one of the thinnest it is rather tiny than broken off.
			if (size < (slim && most === WHOLE ? least * 0.55 : least)) continue;
			lay(rows, 'title', (left + right) / 2, from + long / 2 + (to - from - long) * place, size, how);
			complete = words === lettering(title, WHOLE);
			return true;
		}
		return false;
	};
	/** Whoever wrote it, in a room of their own. */
	const signed = ({ from, to, left, right }: Room, how: Setting, place = 0.5): boolean => {
		if (plain) return true;
		const wide = right - left;
		for (const name of names) {
			const said = how.capitals ? name.toUpperCase() : name;
			const reach = measure(said, how.face, how.track ?? (how.capitals ? 0.05 : 0));
			const size = Math.min((to - from) / reach, wide * (how.share ?? 0.5), how.most ?? h * 0.085);
			if (size < least * 0.9) continue;
			put(said, 'author', (left + right) / 2, from + (reach * size) / 2 + (to - from - reach * size) * place, size, reach * size, how);
			return true;
		}
		return false;
	};
	/** The last name from left to right, where the book is thick enough for it. How much of its length that took. */
	const signedAcross = (y: number, how: Setting, wide = w * 0.86, most = h * 0.07): number => {
		const name = names.at(-1);
		if (flat || plain || !name) return 0;
		const said = how.capitals ? name.toUpperCase() : name;
		const reach = measure(said, how.face, how.track ?? (how.capitals ? 0.05 : 0));
		const size = Math.min(wide / reach, most);
		if (size < least * 0.9) return 0;
		put(said, 'author', w / 2, y + size * 0.6, size, reach * size, how, true);
		return size * 1.2;
	};
	/** Title and author in one room, one after the other. The author gives way first. */
	const both = (room: Room, how: Setting, name: Partial<Setting> = {}, { first = false, apart = false } = {}): void => {
		const { from, to, left, right } = room;
		const long = to - from;
		const alone = along(lettering(title, WHOLE), long, right - left, how).size;
		if (!plain) for (const who of names) {
			const by: Setting = { ...how, share: 0.46, ...name };
			const said = by.capitals ? who.toUpperCase() : who;
			const reach = measure(said, by.face, by.track ?? (by.capitals ? 0.05 : 0));
			let size = Math.min((right - left) * by.share!, Math.max(least * 0.9, alone * 0.74), h * 0.075, (long * 0.42) / reach);
			if (size < least * 0.9) continue;
			const beside = () => along(lettering(title, WHOLE), long - reach * size - Math.max(size * 0.9, long * 0.05), right - left, how);
			let main = beside();
			if (main.size < Math.max(least, Math.min(alone * 0.62, least * 1.5))) continue;
			// It is the title that is to be read first.
			if (size > main.size * 0.8) {
				size = Math.max(least * 0.9, main.size * 0.8);
				main = beside();
			}
			const rest = long - reach * size - Math.max(size * 0.9, long * 0.05);
			const spare = rest - main.long;
			const [head, foot] = first ? [reach * size, main.long] : [main.long, reach * size];
			// They stand together in the middle, or each at its own end.
			const start = from + (apart ? 0 : spare / 2);
			const end = apart ? to : to - spare / 2;
			const titleAt = first ? end - foot / 2 : start + head / 2;
			const nameAt = first ? start + head / 2 : end - foot / 2;
			lay(main.rows, 'title', (left + right) / 2, titleAt, main.size, how);
			complete = true;
			put(said, 'author', (left + right) / 2, nameAt, size, reach * size, by);
			return;
		}
		titled(room, how, apart ? 0 : 0.5);
	};
	/** The mark of a house, at the foot. */
	const mark = (y: number, fill: string, size = Math.min(w * 0.3, h * 0.04)) => {
		if (w < 9) return;
		const box = { x: w / 2 - size / 2, y: y - size / 2, w: size, h: size, fill };
		const thin = Math.max(0.6, size * 0.13);
		const kind = Math.floor(third * 5);
		if (kind === 0) shapes.push({ ...box, round: size / 2, line: thin }, { x: w / 2 - size * 0.16, y: y - size * 0.16, w: size * 0.32, h: size * 0.32, round: size * 0.16, fill });
		else if (kind === 1) shapes.push({ ...box, turned: true, x: box.x + size * 0.14, y: box.y + size * 0.14, w: size * 0.72, h: size * 0.72 });
		else if (kind === 2) shapes.push(...[0, 1, 2].map((i) => ({ ...box, y: box.y + i * size * 0.38, h: size * 0.2 })));
		else if (kind === 3) shapes.push({ ...box, round: size / 2 }, { ...box, x: box.x + size * 0.28, y: box.y - size * 0.1, w: size * 0.86, h: size * 0.86, round: size / 2, fill: paper });
		else shapes.push({ ...box, line: thin }, { x: w / 2 - size * 0.17, y: y - size * 0.17, w: size * 0.34, h: size * 0.34, fill });
	};

	const main: Setting = { face, fill: ink, capitals };
	if (look === 'stack' && flat) look = 'split';
	if (slim) {
		least *= 0.72;
		const tall = 0.03 + luck * 0.03;
		if (other < 0.7) bar(0, at(tall), band);
		if (other > 0.3) bar(at(1 - tall), at(tall), band);
		both(whole(tall + 0.025, 0.975 - tall), { ...main, share: 0.7 }, {}, { first: third < 0.35, apart: true });
	} else switch (look) {
		case 'wrap': {
			art = { whole: true, veil: 0.8 };
			both(whole(0.07, 0.86), main, { face: other < 0.5 ? face : 'sans' }, { first: luck < 0.4, apart: other > 0.6 });
			mark(at(0.935), ink);
			break;
		}
		case 'inlay': {
			const head = luck < 0.65;
			const deep = 0.2 + other * 0.1;
			art = { whole: false, y: head ? 0 : at(1 - deep), h: at(deep) };
			across(at(head ? deep : 1 - deep), band, Math.max(1, h * 0.012));
			both(head ? whole(deep + 0.05, 0.95) : whole(0.05, 0.95 - deep), main, {}, { first: third < 0.3, apart: other > 0.5 });
			break;
		}
		case 'ribs': {
			// Cords under leather, and what is said in the rooms between them.
			paper = mix(paper, '#120b07', dark ? 0.25 : 0.42);
			const gold = legible(luck < 0.6 ? '#e2c27c' : mix(band, '#fff6df', 0.55), paper);
			const tall = Math.max(2, h * 0.024);
			for (const y of [0.09, 0.2, 0.62, 0.9]) {
				bar(at(y) - tall / 2, tall, mix(paper, '#ffffff', 0.16));
				bar(at(y) - tall / 2, tall * 0.3, '#ffffff', { opacity: 0.2 });
				bar(at(y) + tall / 2, tall * 0.4, '#000000', { opacity: 0.34 });
			}
			mark(at(0.145), gold, Math.min(w * 0.34, h * 0.045));
			across(at(0.945), gold);
			across(at(0.045), gold);
			titled(whole(0.235, 0.595), { ...main, fill: gold });
			signed(whole(0.655, 0.87), { face, fill: gold, share: 0.46 });
			break;
		}
		case 'label': {
			const pale = other < 0.55;
			const [on, said] = pale ? ['#f5efe0', legible(mix(dark ? paper : band, '#1a140c', 0.35), '#f5efe0')] : [band, print];
			const [x, y, tall] = [w * 0.09, at(0.1), at(0.58)];
			shapes.push({ x, y, w: w - 2 * x, h: tall, fill: on, round: Math.min(2, w * 0.06) });
			const inset = Math.max(1.4, w * 0.055);
			if (w > 13) shapes.push({ x: x + inset, y: y + inset, w: w - 2 * (x + inset), h: tall - 2 * inset, fill: said, line: hair, opacity: 0.6 });
			titled({ from: y + inset * 3, to: y + tall - inset * 3, left: x + inset, right: w - x - inset }, { ...main, fill: said, share: 0.66 });
			signed(whole(0.72, 0.94), { face, fill: ink });
			break;
		}
		case 'zones': {
			// Three fields, as a paperback of the thirties has them.
			const [on, said] = [band, print];
			bar(0, at(0.25), on);
			bar(at(0.79), at(0.21), on);
			titled(whole(0.285, 0.755), main);
			if (!signedAcross(at(0.09), { face, fill: said })) signed(whole(0.03, 0.225), { face, fill: said, share: 0.5 });
			mark(at(0.895), said, Math.min(w * 0.42, h * 0.06));
			break;
		}
		case 'split': {
			const cut = 0.6 + other * 0.08;
			const under = luck < 0.6;
			bar(under ? at(cut) : 0, at(1 - cut), band);
			titled(under ? whole(0.05, cut - 0.035) : whole(1.035 - cut, 0.95), { ...main, share: 0.66 });
			signed(under ? whole(cut + 0.035, 0.95) : whole(0.05, 0.965 - cut), { face, fill: print, capitals: capitals && third < 0.5 });
			break;
		}
		case 'rail': {
			const thick = w * 0.15;
			const [left, right] = luck < 0.5 ? [thick, w] : [0, w - thick];
			shapes.push({ x: luck < 0.5 ? 0 : w - thick, y: 0, w: thick, h, fill: band });
			both({ from: at(0.06), to: at(0.94), left, right }, { ...main, share: 0.66 }, { face: 'sans' }, { first: other < 0.4, apart: true });
			break;
		}
		case 'series': {
			// White, and the same for all of them but for one colour.
			const tone = luminance(parts(band)) < 0.45 ? band : dark ? paper : mix(band, '#16130f', 0.55);
			paper = mix('#f7f3ea', skin.paper, 0.05);
			ink = legible(mix(tone, '#16130f', 0.7), paper);
			bar(0, at(0.035), tone);
			across(at(0.055), tone);
			both(whole(0.095, 0.87), { ...main, fill: ink }, { fill: legible(tone, paper) }, { first: true, apart: other < 0.6 });
			mark(at(0.935), tone);
			break;
		}
		case 'block': {
			const took = signedAcross(at(0.955) - Math.min(w * 0.3, h * 0.07), { face: 'sans', fill: ink });
			const room = whole(0.045, took ? 0.955 - took / h - 0.05 : 0.955);
			if (took) titled(room, { ...main, share: 0.86 }, 0);
			else both(room, { ...main, share: 0.86 }, { face: 'sans', share: 0.44, capitals: false }, { apart: true });
			break;
		}
		case 'foil': {
			paper = mix(paper, '#0a0a0e', dark ? 0.35 : 0.72);
			const metal = legible(luck < 0.6 ? '#e0bf74' : '#d5dae2', paper);
			for (const y of [0.05, 0.068, 0.932, 0.95]) across(at(y), metal);
			if (w > 11) for (const y of [0.115, 0.885]) shapes.push({ x: w / 2 - w * 0.09, y: at(y) - w * 0.09, w: w * 0.18, h: w * 0.18, fill: metal, turned: true });
			both(whole(0.16, 0.84), { ...main, fill: metal }, {}, { first: other < 0.4 });
			break;
		}
		case 'weave': {
			const n = Math.max(2, Math.min(3, Math.round(w / 9)));
			const step = w / n;
			const rows = Math.max(1, Math.round(at(0.16) / step));
			const deep = rows * step;
			const round = other < 0.5;
			for (const y of [0, h - deep]) {
				bar(y, deep, band);
				for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
					const size = step * (round ? 0.52 : 0.46);
					shapes.push({ x: (i + 0.5) * step - size / 2, y: y + (r + 0.5) * step - size / 2, w: size, h: size, fill: third < 0.5 ? paper : print, ...(round ? { round: size / 2 } : { turned: true }) });
				}
			}
			both({ from: deep + at(0.035), to: h - deep - at(0.035), left: 0, right: w }, main, {}, { first: luck < 0.35 });
			break;
		}
		case 'stack': {
			// One word under the other, where it is thick enough for that.
			const words = (capitals ? lettering(title, 34).toUpperCase() : lettering(title, 34)).split(/\s+/);
			const track = capitals ? 0.02 : 0;
			const reach = Math.max(...words.map((word) => measure(word, face, track)));
			const size = Math.min((w * 0.86) / reach, at(0.15), at(0.62) / words.length);
			// A few small words at the head of a long back would look lost.
			if (plain || size < least * 1.1 || size * words.length < h * 0.2 || lettering(title, 34) !== lettering(title, 400)) {
				bar(0, at(0.045), band);
				bar(at(0.955), at(0.045), band);
				both(whole(0.085, 0.915), { ...main, share: 0.72 }, {}, { apart: true, first: other < 0.4 });
				break;
			}
			complete = true;
			words.forEach((word, i) => put(word, 'title', w / 2, at(0.07) + size * (0.5 + i * 1.02), size, measure(word, face, track) * size, { ...main, track }, true));
			const under = at(0.07) + size * words.length * 1.02 + at(0.035);
			across(under, band, Math.max(1, h * 0.01));
			if (!signedAcross(at(0.86), { face, fill: ink })) signed({ from: under + at(0.05), to: at(0.95), left: 0, right: w }, { face, fill: ink }, 1);
			break;
		}
		case 'frame': {
			const [x, y] = [Math.max(1.5, w * 0.1), Math.max(1.5, w * 0.1) + at(0.015)];
			shapes.push({ x, y, w: w - 2 * x, h: h - 2 * y, fill: band, line: hair * 1.2 });
			if (w > 15) shapes.push({ x: x + hair * 2.6, y: y + hair * 2.6, w: w - 2 * (x + hair * 2.6), h: h - 2 * (y + hair * 2.6), fill: band, line: hair * 0.7 });
			both({ from: y + at(0.05), to: h - y - at(0.05), left: x + hair * 2, right: w - x - hair * 2 }, { ...main, share: 0.6 }, {}, { first: luck < 0.5, apart: other < 0.5 });
			break;
		}
		case 'plain': {
			// Nothing but a rule between the two of them.
			const y = 0.66;
			titled(whole(0.06, y - 0.03), { ...main, share: 0.72 }, 0);
			if (names.length && !plain) across(at(y), band, Math.max(1, h * 0.012));
			signed(whole(y + 0.035, 0.94), { face, fill: ink }, 0);
		}
	}
	// A thick paperback has been opened before.
	if (!slim && w > 17 && ['wrap', 'split', 'block', 'zones', 'inlay'].includes(look) && next(11) < 0.55)
		for (const x of [0.24 + next(12) * 0.12, 0.66 + next(13) * 0.12]) shapes.push({ x: w * x, y: 0, w: 0.7, h, fill: '#ffffff', opacity: 0.17 });
	return { back: { paper, art, shapes, lines }, said: complete };
}

/* ── How thick it is ────────────────────────────────────────────────────── */

/**
 * As a share of how tall it stands, by its pages: 200 of them are some 14 mm on a paperback of 20 cm, and
 * the covers are on every one. A book nobody has counted is as thick as an ordinary one.
 */
export const girth = (pages: number | null | undefined): number => 0.014 + Math.min(1200, Math.max(140, pages || 250)) * 0.00026;
