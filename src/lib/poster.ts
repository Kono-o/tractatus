import type { Year } from '$lib/api/schema';
import { onTheWay, rich } from './dye';
import { lettering } from './spine';
import { figures, spread, standing, weeksOf } from './sum';
import { monthName, peak, thinkerOf, type Thinker } from './year';

/**
 * What the last picture of a year is made of, for the slide and for the picture that is sent alike:
 * bookmarks that hang from its shelf, a portrait with the weeks of the year around it, and stamps with
 * the writers who were read most. Everything here is only shapes; whoever draws them says how large.
 */

/* ── Bookmarks ──────────────────────────────────────────────────────────── */

/** On 24 by 24, as the icons of the app are (Lucide). */
export const ICONS = {
	books: '<path d="M12 5v16"/><path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z"/>',
	pages: '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M16 13H8"/><path d="M16 17H8"/>',
	time: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6h4"/>',
	days: '<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M8 13h.01"/><path d="M12 13h.01"/><path d="M16 13h.01"/><path d="M8 17h.01"/><path d="M12 17h.01"/>',
	streak: '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>',
	hour: '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
	wrote: '<path d="M14.086 18.412A2 2 0 0 1 12.67 19H5v-7.672a2 2 0 0 1 .586-1.414L11.75 3.75a6 6 0 1 1 8.49 8.49z"/><path d="M16 8 2 22"/><path d="M17.488 15H9"/>',
	read: '<circle cx="6" cy="15" r="4"/><circle cx="18" cy="15" r="4"/><path d="M14 15a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M2.5 13 5 7c.7-1.3 1.4-2 3-2"/><path d="M21.5 13 19 7c-.7-1.3-1.5-2-3-2"/>',
	stars: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"/>',
	heard: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
	authors: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
	followers: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>'
};
export type IconId = keyof typeof ICONS;
export const icon = (id: IconId, ink: string, stroke = 1.9) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${ink}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICONS[id]}</svg>`;

/** How many hang there, and how far down each comes: the longest in the middle, as a curtain is drawn. */
export const MARKS = 5;
export const REACH = [0.82, 0.93, 1, 0.9, 0.79];
/** What is said on them, what counts most first. */
export const marksOf = (y: Year) => figures(y).slice(0, MARKS);

/** Deep ones and light ones by turns, so that each is seen beside the next. */
export const cloths = (inks: readonly string[], many: number): string[] => spread(inks, many).map((ink, i) => (i % 2 ? ink : rich(ink, 0.47 + i * 0.02)));

const luminance = (hex: string) => [0.2126, 0.7152, 0.0722].reduce((sum, share, i) => sum + share * (parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255) ** 2.2, 0);
/** What can be read on such a colour: the darkest shade of it, or white. */
export const legible = (on: string) => (luminance(on) > 0.21 ? onTheWay(on, '#05040c', 0.86) : '#ffffff');

const at = (n: number) => +n.toFixed(1);
/** A ribbon with its end cut out, and the thread along its sides. */
export function ribbon(w: number, h: number): { shape: string; threads: string } {
	const notch = w * 0.2;
	const [near, far] = [w * 0.07, w * 0.93];
	return { shape: `M0 0H${at(w)}V${at(h)}L${at(w / 2)} ${at(h - notch)}L0 ${at(h)}Z`, threads: `M${at(near)} 0V${at(h - w * 0.12)}M${at(far)} 0V${at(h - w * 0.12)}` };
}

/* ── The portrait ───────────────────────────────────────────────────────── */

/** Half the width of all of it, and of the portrait in the middle. */
export const [HALO, FACE] = [222, 138];
export interface Ray { d: string; week: number; /** A week with nothing in it is only a dot. */ still: boolean }
/** The weeks go round it as the hours go round a clock, longer where more was done. */
export function haloOf(y: Year): { rays: Ray[]; months: { name: string; x: number; y: number }[] } | null {
	const year = weeksOf(y);
	if (!year) return null;
	const n = year.weeks.length;
	const point = (week: number, far: number) => {
		const turn = (week / n) * Math.PI * 2 - Math.PI / 2;
		return [at(Math.cos(turn) * far), at(Math.sin(turn) * far)];
	};
	const from = FACE + 14;
	return {
		rays: year.weeks.map((level, week) => ({ week, still: !level, d: `M${point(week, from).join(' ')}L${point(week, from + (level ? 6 + 36 * level : 0.1)).join(' ')}` })),
		months: year.months.map(({ name }, i) => {
			const [x, z] = point(((i + 0.5) / 12) * n, HALO - 10);
			return { name: name[0], x, y: z };
		})
	};
}

/** Who is in the middle: whom they read like, or before anybody can tell, themselves. */
export function middleOf(y: Year): { thinker: Thinker | null; lead: string; name: string; note: string } {
	const thinker = thinkerOf(y);
	if (thinker) return { thinker, lead: 'You read like', name: thinker.name, note: thinker.kind };
	const months = y.books.months;
	if (months.some(Boolean)) return { thinker, lead: 'Busiest month', name: monthName(peak(months)), note: `${y.books.finished} ${y.books.finished === 1 ? 'book' : 'books'} finished` };
	return { thinker, lead: 'Reader', name: `@${y.reader.username}`, note: y.days.active ? `Here on ${y.days.active} ${y.days.active === 1 ? 'day' : 'days'}` : 'Nothing finished yet' };
}

/** What is said at the foot about the portraits, naming whoever has to be named. Plato's is the only one of ours that asks for it. */
export const thanksFor = (thinker: Thinker | null, credits: readonly string[]) =>
	['Portraits from Wikimedia Commons', ...new Set([...(thinker?.id === 'plato' ? ['Marie-Lan Nguyen, CC BY 2.5'] : []), ...credits])].join('. ');

/* ── Stamps ─────────────────────────────────────────────────────────────── */

export const STAMP = { w: 214, h: 268 };
export const TILT = [-3.4, 2.2, -1.6, 3.6];
/** A square of paper with a row of small holes torn through on every side. */
export function perforated(w: number, h: number, hole = 5.4): string {
	const side = (long: number) => {
		const n = Math.round(long / (hole * 3.1));
		return { n, step: long / n };
	};
	const [x, y] = [side(w), side(h)];
	const run = (n: number, step: number, [dx, dy]: [number, number]) =>
		Array.from({ length: n }, () => {
			const flat = (step - hole * 2) / 2;
			const move = (by: number) => `l${at(dx * by)} ${at(dy * by)}`;
			return `${move(flat)}a${hole} ${hole} 0 0 0 ${at(dx * hole * 2)} ${at(dy * hole * 2)}${move(flat)}`;
		}).join('');
	return `M0 0${run(x.n, x.step, [1, 0])}${run(y.n, y.step, [0, 1])}${run(x.n, x.step, [-1, 0])}${run(y.n, y.step, [0, -1])}Z`;
}

export interface Stamp {
	/** The writer whose portrait is on it. None on the stamp of a book. */
	author: string | null;
	/** Shown when there is no portrait, or in its place. */
	book: { title: string; bookAuthor: string | null; coverUrl: string | null };
	name: string;
	/** What it is worth. */
	note: string;
}
/** The last name is enough on something so small, unless both fit. */
const signed = (name: string) => (name.length <= 17 ? name : (name.replace(/,? (Jr|Sr|I{2,3})\.?$/, '').split(/\s+/).at(-1) ?? name));
/** Up to four: whom they read most, and then the books they liked best. */
export function stampsOf(y: Year, most = 4): Stamp[] {
	const authors = y.books.topAuthors.slice(0, most).map(({ author, books, covers: [book] }): Stamp => ({ author, book, name: signed(author), note: `${books} ${books === 1 ? 'book' : 'books'}` }));
	const used = new Set(authors.map(({ book }) => book?.title));
	const books = standing(y, 12).filter(({ title, rating }) => rating && !used.has(title)).slice(0, most - authors.length).map((book): Stamp => ({ author: null, book, name: lettering(book.title, 22), note: `${book.rating} ${book.rating === 1 ? 'star' : 'stars'}` }));
	return [...authors, ...books].filter(({ book }) => book);
}
/** Two inks for a photograph: what is dark in it, and what is light. */
export const duotone = (ink: string): [string, string] => [onTheWay(ink, '#06040f', 0.88), onTheWay(ink, '#ffffff', 0.86)];

/** A seal with a wavy edge, around the middle of 130 by 130. An eye and the year go on it. */
export const SEAL = (() => {
	const [n, r] = [18, 58];
	const on = (i: number, far: number) => [at(65 + Math.sin((i / n) * Math.PI) * far), at(65 - Math.cos((i / n) * Math.PI) * far)].join(' ');
	return `M${on(0, r)}${Array.from({ length: n }, (_, i) => `Q${on(i * 2 + 1, r + 12)} ${on(i * 2 + 2, r)}`).join('')}Z`;
})();

/** A glint, around the middle of its own place. */
export const SPARK = 'M0-10C1-2.4 2.4-1 10 0 2.4 1 1 2.4 0 10-1 2.4-2.4 1-10 0-2.4-1-1-2.4 0-10z';
