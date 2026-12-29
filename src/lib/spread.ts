import type { Year, YearBook } from '$lib/api/schema';
import { onTheWay, rich } from './dye';
import { ICONS, cloths, factsOf, legible, restOf, type Fact, type IconId } from './poster';
import { spread, weeksOf } from './sum';
import { made } from './texture';
import type { Thinker } from './year';

/**
 * The lower half of the last picture of a year: a book that lies open, with the weeks of the year for the
 * lines of its text, and what lies below it. Each is one drawing, with the words and the pictures that go
 * on it named beside it, because the slide sets those in the page and the server sets them in its own way.
 */
export interface Word {
	x: number;
	/** Where its letters stand. */
	y: number;
	size: number;
	text: string;
	ink: string;
	face: 'title' | 'ui';
	from?: 'start' | 'middle' | 'end';
}
/** Somebody's portrait, or the cover of a book. */
export interface Plate { x: number; y: number; w: number; h: number; round?: number; /** Only its top is round. */ arch?: boolean; book?: YearBook }
export interface Drawn { id: string; w: number; h: number; art: string; /** What lies on its pictures. */ over?: string; words: Word[]; plates: Plate[]; tilt?: number }

const at = (n: number) => +n.toFixed(1);

/* ── Letters ────────────────────────────────────────────────────────────── */

/** How wide they are, in hundredths of their size: enough to know where a word ends. */
const WIDTHS = {
	title: { ' .,\'’ijl': 26, 'frtIs': 38, 'mM': 92, 'wW': 88, 'ACDGHKNOQRUVXY&': 76, 'BEFLPSTZJ': 62 },
	ui: { ' .,\'’ijlI': 25, 'frt1': 38, 'mM': 92, 'wW': 90, 'ACDGHKNOQRUVXY&': 74, 'BEFLPSTZJ': 63 }
};
export const lengthOf = (text: string, size: number, face: Word['face']): number => {
	const table = Object.entries(WIDTHS[face]);
	return ([...text].reduce((sum, letter) => sum + (table.find(([some]) => some.includes(letter))?.[1] ?? 56), 0) / 100) * size * (0.96);
};
/** As large as was asked for, or as there is room for. */
export const within = (text: string, size: number, room: number, face: Word['face'] = 'title') => Math.min(size, (size * room) / lengthOf(text, size, face));

/** The same luck for the same year. */
function lots(seed: number) {
	let luck = seed;
	return () => ((luck = (Math.imul(luck, 1103515245) + 12345) & 0x7fffffff) >>> 8) / 0x7fffff;
}

/* ── The book ───────────────────────────────────────────────────────────── */

export const BOOK = { w: 968, h: 372 };
const MID = BOOK.w / 2;

/** A paragraph for each month, in rows of `cols`. Its name takes the first two lines, and a book that was finished in it is pasted in. */
function paragraphs(y: Year, inks: readonly string[], left: number, [from, to]: [number, number], cols: number): Pick<Drawn, 'art' | 'words' | 'plates'> {
	const { weeks, months } = weeksOf(y)!;
	const next = lots(y.year! * 31 + from);
	const dark = onTheWay(inks[0], '#0b0818', 0.82);
	const tints = spread(inks, weeks.length);
	const best = weeks.indexOf(Math.max(...weeks));
	const rows = Math.ceil((to - from) / cols);
	const [wide, high] = [428 / cols, 266 / rows];
	const [words, plates]: [Word[], Plate[]] = [[], []];
	let art = '';
	for (let m = from; m < to; m++) {
		const x = left + ((m - from) % cols) * wide;
		const top = 74 + Math.floor((m - from) / cols) * high;
		const room = wide - 20;
		const [begin, end] = [months[m].week, months[m + 1]?.week ?? weeks.length];
		const read = y.books.all.filter(({ endDate }) => +endDate.slice(5, 7) === m + 1 && endDate.startsWith(String(y.year)));
		const book = [...read].sort((a, b) => Number(!!b.coverUrl) - Number(!!a.coverUrl) || (b.rating ?? 0) - (a.rating ?? 0))[0];
		const tall = high - 13;
		const plate = book && { w: Math.round(tall / 1.5), h: Math.round(tall) };
		const name = lengthOf(months[m].name, 27, 'title') + 9;
		if (plate) {
			const px = Math.round(x + room - plate.w);
			// The others of that month are behind it.
			for (let i = Math.min(2, read.length - 1); i > 0; i--) art += `<rect x="${px + i * 4}" y="${at(top - i * 1.5)}" width="${plate.w}" height="${plate.h}" rx="2.5" fill="${rich(inks[i], 0.56, true)}" stroke="#fff" stroke-width="1"/>`;
			art += `<rect x="${px - 1}" y="${at(top + 2)}" width="${plate.w + 3}" height="${plate.h + 1}" rx="3" fill="${dark}" opacity=".25"/>`;
			plates.push({ x: px, y: at(top), ...plate, round: 2.5, book });
		}
		const step = Math.min(13, tall / (end - begin));
		for (let week = begin; week < end; week++) {
			const row = week - begin;
			const indent = row < 2 ? name : 0;
			const long = room - indent - (plate ? plate.w + 10 : 0);
			const [lx, ly] = [x + indent, top + 1 + row * step];
			const level = weeks[week];
			// The marker goes over the line as far as there was something to read or to write.
			if (level) art += `<path class="line" style="--w:${week}" d="M${at(lx - 3)} ${at(ly - 2 + next())}L${at(lx + long * level + 3)} ${at(ly - 3 + next())}l${at(next() * 3 - 1)} 10.5L${at(lx - 4)} ${at(ly + 8 + next())}Z" fill="${tints[week]}"/>`;
			let text = '';
			for (let done = 0; done < long - 5;) {
				const word = Math.min(long - done, 7 + next() * 19);
				text += `M${at(lx + done)} ${at(ly + 2.6)}h${at(Math.max(1, word - 4))}`;
				done += word + 3;
			}
			art += `<path class="week" d="${text}" stroke="${dark}" stroke-width="3.6" stroke-linecap="round" opacity="${level ? 0.72 : 0.17}"/>`;
			if (week === best && level) {
				// Whoever read this drew a ring around the name of its month.
				const [cx, cy, rx] = [x + name / 2 - 5, top + 9, name / 2 + 4];
				art += `<path d="M${at(cx - rx * 0.7)} ${at(cy - 12)}C${at(cx + rx * 0.5)} ${at(cy - 20)} ${at(cx + rx * 1.3)} ${at(cy - 7)} ${at(cx + rx)} ${at(cy + 4)}S${at(cx - rx * 0.6)} ${at(cy + 18)} ${at(cx - rx)} ${at(cy + 5)}S${at(cx - rx * 0.4)} ${at(cy - 17)} ${at(cx + rx * 0.7)} ${at(cy - 13)}" fill="none" stroke="${rich(inks[1], 0.56)}" stroke-width="2.6" stroke-linecap="round"/>`;
			}
		}
		words.push({ x: at(x), y: at(top + 18), size: 27, text: months[m].name, ink: dark, face: 'title' });
	}
	return { art, words, plates };
}

const sign = (id: IconId, x: number, y: number, r: number, cloth: string) =>
	`<circle cx="${at(x)}" cy="${at(y)}" r="${r}" fill="${cloth}"/><g transform="translate(${at(x - r * 0.62)} ${at(y - r * 0.62)}) scale(${(r * 1.24) / 24})" fill="none" stroke="${legible(cloth)}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${ICONS[id]}</g>`;

/** What else was counted, as a book says what is in it. */
function contents(rest: ReturnType<typeof restOf>, inks: readonly string[], left: number): Pick<Drawn, 'art' | 'words' | 'plates'> {
	const dark = onTheWay(inks[0], '#0b0818', 0.82);
	const tints = cloths(inks, Math.max(3, rest.length));
	const step = Math.min(62, 268 / rest.length);
	const top = 72 + (268 - step * rest.length) / 2;
	const words: Word[] = [];
	const art = rest.map(({ id, value, unit, label }, i) => {
		const y = top + step * (i + 0.5);
		const [begin, end] = [left + 50, left + 424];
		const more = unit ? lengthOf(unit, 27, 'title') + 3 : 0;
		words.push({ x: begin, y: at(y + 9), size: 27, text: label, ink: dark, face: 'ui' });
		words.push({ x: at(end - more), y: at(y + 13), size: 44, text: value, ink: dark, face: 'title', from: 'end' });
		if (unit) words.push({ x: end, y: at(y + 13), size: 27, text: unit, ink: dark, face: 'title', from: 'end' });
		const [a, b] = [begin + lengthOf(label, 27, 'ui') + 14, end - more - lengthOf(value, 44, 'title') - 12];
		return sign(id, left + 18, y, 18, tints[i]) + (b - a > 16 ? `<path d="M${at(b)} ${at(y + 9)}H${at(a)}" stroke="${dark}" stroke-width="3" stroke-linecap="round" stroke-dasharray="0 9.5" opacity=".34"/>` : '');
	}).join('');
	return { art, words, plates: [] };
}

/**
 * The year on two pages: on the left every week is a line, marked as far as there was something in it,
 * and on the right is what else was counted. With only one of the two to say, it has both pages. `said`
 * is whether the right one is to be used for that at all. Null when there is neither.
 */
export function openBook(y: Year, inks: readonly string[], said = true): Drawn | null {
	const { w, h } = BOOK;
	const rest = said ? restOf(y) : [];
	const [near, far] = [36, MID + 26];
	const half = Math.ceil(rest.length / 2);
	const pages = weeksOf(y)
		? rest.length ? [paragraphs(y, inks, near, [0, 12], 3), contents(rest, inks, far)] : [paragraphs(y, inks, near, [0, 6], 2), paragraphs(y, inks, far, [6, 12], 2)]
		: rest.length ? [contents(rest.slice(0, half), inks, near), ...(rest.length > 1 ? [contents(rest.slice(half), inks, far)] : [])] : [];
	if (!pages.length) return null;

	const paper = onTheWay(inks[0], '#fffefb', 0.955);
	const dark = onTheWay(inks[0], '#0b0818', 0.82);
	const board = rich(inks[0], 0.4, true);
	const page = (side: 1 | -1, out = 0) => {
		const x = (n: number) => at(MID + side * n);
		return `M${MID} 30C${x(70)} 8 ${x(210)} 6 ${x(MID - 13 + out)} 17V${h - 27}C${x(210)} ${h - 38} ${x(70)} ${h - 36} ${MID} ${h - 14}Z`;
	};
	// The leaves below the ones it is open at, each showing a little of its edge.
	const leaves = [8, 6, 4, 2].map((n) => `<g transform="translate(0 ${n * 0.9})" fill="${onTheWay(paper, dark, n % 4 ? 0.1 : 0.24)}"><path d="${page(-1, n * 0.8)}"/><path d="${page(1, n * 0.8)}"/></g>`).join('');
	// Slips between them, and the ribbon.
	const slips = [[1, 92, 1], [1, 142, 2], [-1, 230, 1]].map(([side, z, n]) => `<rect x="${side > 0 ? w - 26 : -8}" y="${z}" width="34" height="30" rx="3" fill="${rich(inks[n], 0.6, true)}"/>`).join('');
	const art =
		`<defs>${made('leaves', 'paper')}${made('leaves-too', 'paper', 200, 150)}${made('board', 'cloth')}<linearGradient id="fold"><stop offset="0" stop-color="${dark}" stop-opacity=".05"/><stop offset=".1" stop-color="${dark}" stop-opacity="0"/><stop offset=".4" stop-color="${dark}" stop-opacity=".02"/><stop offset=".47" stop-color="${dark}" stop-opacity=".12"/><stop offset=".5" stop-color="${dark}" stop-opacity=".42"/><stop offset=".53" stop-color="${dark}" stop-opacity=".12"/><stop offset=".6" stop-color="${dark}" stop-opacity=".02"/><stop offset=".9" stop-color="${dark}" stop-opacity="0"/><stop offset="1" stop-color="${dark}" stop-opacity=".05"/></linearGradient></defs>` +
		`${slips}<rect x="1" y="10" width="${w - 2}" height="${h - 20}" rx="11" fill="${board}"/><rect x="1" y="10" width="${w - 2}" height="${h - 20}" rx="11" fill="url(#board)"/><rect x="1" y="${h - 22}" width="${w - 2}" height="12" rx="6" fill="#000" opacity=".16"/>` +
		`${leaves}<path d="${page(-1)}" fill="${paper}"/><path d="${page(1)}" fill="${paper}"/><path d="${page(-1)}" fill="url(#leaves)"/><path d="${page(1)}" fill="url(#leaves-too)"/><path d="${page(-1)}${page(1)}" fill="url(#fold)"/>` +
		pages.map((one) => one.art).join('') +
		`<path d="M${MID - 8} 27q8 4 16 0V${h - 2}l-8-9-8 9z" fill="${rich(inks[1], 0.56, true)}"/><path d="M${MID - 8} 27q8 4 16 0V${h - 2}l-8-9-8 9z" fill="url(#board)"/><path d="M${MID - 8} 27q8 4 16 0v26h-16z" fill="#000" opacity=".12"/>`;
	const heading = (text: string, x: number): Word => ({ x, y: 53, size: 25, text, ink: onTheWay(dark, paper, 0.28), face: 'ui' });
	return {
		id: 'book', w, h, art,
		words: [heading(weeksOf(y) ? 'A line for every week' : 'In numbers', near), ...(pages.length > 1 && weeksOf(y) && rest.length ? [heading('In numbers', far)] : []), ...pages.flatMap(({ words }) => words)],
		plates: pages.flatMap(({ plates }) => plates)
	};
}

/* ── What lies below it ─────────────────────────────────────────────────── */

const TALL = 134;
/** A soft shadow under something of paper. */
export const under = (id: string, shape: string) => `<defs><filter id="u-${id}" x="-20%" y="-30%" width="140%" height="170%"><feGaussianBlur stdDeviation="6"/></filter></defs><g transform="translate(0 7)" opacity=".34" filter="url(#u-${id})">${shape}</g>`;

/** Whom they read like, on a card with their portrait, held by a strip of tape. */
function card({ name, kind }: Thinker, inks: readonly string[]): Drawn {
	const w = 318;
	const ink = onTheWay(inks[0], '#0b0818', 0.82);
	const tape = rich(inks[2], 0.62, true);
	const shape = `<rect x="2" y="2" width="${w - 4}" height="${TALL - 6}" rx="7"`;
	return {
		id: 'card', w, h: TALL, tilt: -1.8,
		art: `<defs>${made('card-paper', 'paper', 60, 230)}${made('tape', 'cloth')}</defs>${under('card', `${shape}/>`)}${shape} fill="${onTheWay(inks[0], '#fffefb', 0.955)}"/>${shape} fill="url(#card-paper)"/><rect x="10" y="10" width="${w - 20}" height="${TALL - 22}" rx="3" fill="none" stroke="${rich(inks[0], 0.5, true)}" stroke-width="1.6" opacity=".55"/>` +
			[`fill="${tape}" opacity=".86"`, 'fill="url(#tape)"'].map((fill) => `<path d="M${w / 2 + 6} -9l84 3-2 5 2 6-2 5 1 5-84-3 2-5-2-6 2-5z" ${fill}/>`).join(''),
		plates: [{ x: 19, y: 19, w: 78, h: 94, round: 39 }],
		words: [
			{ x: 112, y: 47, size: 20, text: 'Reads like', ink, face: 'ui' },
			{ x: 111, y: 80, size: at(within(name, 41, w - 132)), text: name, ink, face: 'title' },
			{ x: 112, y: 106, size: at(within(kind, 19, w - 132, 'ui')), text: kind, ink: onTheWay(ink, '#ffffff', 0.3), face: 'ui' }
		]
	};
}

/** Two books that lie on each other, with their spines to you: the title on one, and what it is on the other. */
function stack({ id, label, note, value }: Fact, inks: readonly string[]): Drawn {
	const w = 380;
	const [upper, lower] = [rich(inks[1], 0.5, true), rich(inks[2], 0.62, true)];
	const said = note ? `${label}, ${note}` : label;
	const lying = (x: number, y: number, wide: number, high: number, cloth: string, bands: number[]) => {
		const gilt = legible(cloth);
		return `<rect x="${x}" y="${y}" width="${wide}" height="${high}" rx="6" fill="${cloth}"/>${bands.map((n) => `<path d="M${x + n} ${y}v${high}M${x + wide - n} ${y}v${high}" stroke="${gilt}" stroke-width="${n % 2 ? 1.6 : 4}" opacity=".6"/>`).join('')}<rect x="${x}" y="${y}" width="${wide}" height="${high}" rx="6" fill="url(#bound-${id})"/><rect x="${x}" y="${y}" width="${wide}" height="${high}" rx="6" fill="url(#round-${id})"/>`;
	};
	return {
		id, w, h: TALL, tilt: 0,
		art: `<defs>${made(`bound-${id}`, 'cloth')}<linearGradient id="round-${id}" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".12"/><stop offset=".22" stop-color="#fff" stop-opacity=".26"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient></defs>` +
			`${under(id, `<rect x="3" y="8" width="${w - 6}" height="${TALL - 14}" rx="8"/>`)}${lying(2, 79, w - 4, 49, lower, [15, 22])}${lying(16, 4, w - 40, 75, upper, [16, 25, 30])}`,
		plates: [],
		words: [
			{ x: 16 + (w - 40) / 2, y: 54, size: at(within(value, 39, w - 122)), text: value, ink: legible(upper), face: 'title', from: 'middle' },
			{ x: w / 2, y: 111, size: at(within(said, 22, w - 70, 'ui')), text: said, ink: legible(lower), face: 'ui', from: 'middle' }
		]
	};
}

/** The month or the day that had the most in it, torn off a calendar. */
function leaf({ id, label, note, value }: Fact, inks: readonly string[]): Drawn {
	const w = 212;
	const ink = onTheWay(inks[0], '#0b0818', 0.82);
	const cloth = rich(inks[0], 0.47, true);
	const paper = onTheWay(inks[0], '#fffefb', 0.955);
	const shape = `<rect x="2" y="2" width="${w - 4}" height="${TALL - 6}" rx="9"`;
	return {
		id, w, h: TALL, tilt: 2.2,
		art: `<defs>${made(`torn-${id}`, 'paper', 120, 40)}</defs>${under(id, `${shape}/>`)}<g transform="rotate(-3.4 ${w / 2} 0)">${shape} fill="${onTheWay(paper, ink, 0.16)}"/></g>${shape} fill="${paper}"/><path d="M2 42V11a9 9 0 0 1 9-9h${w - 22}a9 9 0 0 1 9 9v31z" fill="${cloth}"/>${shape} fill="url(#torn-${id})"/><path d="M2 42h${w - 4}v5h-${w - 4}z" fill="#000" opacity=".1"/>` +
			[52, w - 52].map((x) => `<circle cx="${x}" cy="13" r="5" fill="#000" opacity=".4"/><rect x="${x - 3.5}" y="-8" width="7" height="22" rx="3.5" fill="#f3f2f8"/>`).join(''),
		plates: [],
		words: [
			{ x: w / 2, y: 34, size: 19, text: label, ink: legible(cloth), face: 'ui', from: 'middle' },
			{ x: w / 2, y: note ? 86 : 98, size: at(within(value, note ? 45 : 52, w - 28)), text: value, ink, face: 'title', from: 'middle' },
			...(note ? [{ x: w / 2, y: 113, size: 20, text: note, ink: onTheWay(ink, '#ffffff', 0.2), face: 'ui', from: 'middle' } as const] : [])
		]
	};
}

/** They lie side by side below the book, as many as there is something for. */
export function keepsakes(y: Year, thinker: Thinker | null, inks: readonly string[]): Drawn[] {
	return [...(thinker ? [card(thinker, inks)] : []), ...factsOf(y).map((fact) => (fact.id === 'month' || fact.id === 'day' ? leaf : stack)(fact, inks))];
}
/** Between two of them. */
export const APART = 29;
