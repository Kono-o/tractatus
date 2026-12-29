import type { Year } from '$lib/api/schema';
import { onTheWay, rich } from './dye';
import { lettering } from './spine';
import { count, shortDate } from './format';
import { made } from './texture';
import { counts, figures, spread, standing, type Figure } from './sum';
import { monthName, peak, type Thinker, type ThinkerId } from './year';

/**
 * What the last picture of a year is made of, for the slide and for the picture that is sent alike:
 * bookmarks that hang from its shelf, and stamps with the writers who were read most. The book below them
 * is in spread.ts. Everything here is only shapes; whoever draws them says how large.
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
	followers: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>',
	reviews: '<path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/><path d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/>',
	comments: '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>',
	liked: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
	again: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>'
};
export type IconId = keyof typeof ICONS;
export const icon = (id: IconId, ink: string, stroke = 1.9) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${ink}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICONS[id]}</svg>`;

/** How many hang there, and how far down each comes: the longest in the middle, as a curtain is drawn. */
export const MARKS = 5;
export const REACH = [0.86, 0.94, 1, 0.92, 0.84];
/** What is said on them, what counts most first. */
export const marksOf = (y: Year): Figure[] => figures(y).slice(0, MARKS);
/** What is counted besides, for the right page of the book. */
export function restOf(y: Year, most = 6): Figure[] {
	const said = new Set(marksOf(y).map(({ id }) => id));
	return counts(y).filter(({ id }) => !said.has(id)).slice(0, most);
}

/** Deep ones and light ones by turns, so that each is seen beside the next. */
export const cloths = (inks: readonly string[], many: number): string[] => spread(inks, many).map((ink, i) => (i % 2 ? ink : rich(ink, 0.47 + i * 0.02, true)));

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

/* ── A few words ────────────────────────────────────────────────────────── */

export interface Fact { id: 'longest' | 'month' | 'essay' | 'day'; label: string; /** How much of it. */ note?: string; value: string }
/** Two of them, for what lies below the book beside whom they read like. */
export function factsOf(y: Year, most = 2): Fact[] {
	const { books, essays, days } = y;
	const month = Math.max(...books.months);
	const facts: (Fact | null)[] = [
		books.longest && { id: 'longest', label: 'Longest book', note: books.longest.pageCount ? count(books.longest.pageCount, 'page') : undefined, value: lettering(books.longest.title, 26) },
		month > 1 ? { id: 'month', label: 'Busiest month', note: count(month, 'book'), value: monthName(peak(books.months)) } : null,
		days.busiest && { id: 'day', label: 'Busiest day', value: shortDate(days.busiest.day) },
		essays.loved && { id: 'essay', label: 'Best loved essay', note: count(essays.loved.likeCount, 'like'), value: lettering(essays.loved.title, 26) }
	];
	const some = facts.filter((fact) => fact !== null);
	// One leaf off the calendar is enough, unless there is nothing else.
	const [day] = some.filter(({ id }) => id === 'day');
	const rest = some.filter(({ id }) => id !== 'day');
	return (day && !rest.some(({ id }) => id === 'month') ? [...rest.slice(0, most - 1), day] : rest).slice(0, most);
}
/** What is said at the foot about the portraits, naming whoever has to be named. */
const OWED: Partial<Record<ThinkerId, string[]>> = { plato: ['Marie-Lan Nguyen, CC BY 2.5'], tagore: ['Georges Chevalier, CC BY 4.0'] };
export const thanksFor = (thinker: Thinker | null, credits: readonly string[]) =>
	['Portraits from Wikimedia Commons', ...new Set([...(thinker ? (OWED[thinker.id] ?? []) : []), ...credits])].join('. ');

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
const SEAL = (() => {
	const [n, r] = [18, 58];
	const on = (i: number, far: number) => [at(65 + Math.sin((i / n) * Math.PI) * far), at(65 - Math.cos((i / n) * Math.PI) * far)].join(' ');
	return `M${on(0, r)}${Array.from({ length: n }, (_, i) => `Q${on(i * 2 + 1, r + 12)} ${on(i * 2 + 2, r)}`).join('')}Z`;
})();

/** Pressed out of thick paper: lit from above on its edge and on the ring within. */
export const sealing = (cloth: string) =>
	`<defs>${made('seal-paper', 'paper', 130, 40)}<linearGradient id="seal-lit" x2=".35" y2="1"><stop stop-color="#fff" stop-opacity=".26"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".24"/></linearGradient></defs><path d="${SEAL}" fill="${cloth}"/><path d="${SEAL}" fill="url(#seal-paper)"/><path d="${SEAL}" fill="url(#seal-lit)"/><circle cx="65" cy="65" r="53" fill="${cloth}" opacity=".55"/>`;

/** A glint, around the middle of its own place. */
export const SPARK = 'M0-10C1-2.4 2.4-1 10 0 2.4 1 1 2.4 0 10-1 2.4-2.4 1-10 0-2.4-1-1-2.4 0-10z';
