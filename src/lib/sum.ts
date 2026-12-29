import type { Year, YearBook } from '$lib/api/schema';
import { onTheWay, unpacked, vivid, type Dye } from './dye';
import { quiet } from './marble';
import { clockAt, lasting, minutes, usualHour } from '$lib/year';
import type { IconId } from './poster';

/** What stands on the last slide of a year, for the screen and for the picture of it alike. */

/* ── Its paper ──────────────────────────────────────────────────────────── */

/** The marbled sheet behind it: the reader's own, or in other colours. In the order of the dye. */
export const PAPERS = {
	own: { name: 'Yours', dye: null },
	sea: { name: 'Sea', dye: ['#0a63ff', '#0532cf', '#6fbcff', '#a0a8ff', '#9fe0ff'] },
	iris: { name: 'Iris', dye: ['#3a2fc0', '#130d55', '#8a8cff', '#a08cff', '#6fb8ff'] },
	lilac: { name: 'Lilac', dye: ['#6f5cff', '#3020b0', '#b4b0ff', '#8fa6ff', '#d6dcff'] },
	lagoon: { name: 'Lagoon', dye: ['#00a6bd', '#0560ab', '#86eae2', '#a3b5ff', '#b8f0ff'] },
	moss: { name: 'Moss', dye: ['#00a071', '#005c5c', '#7fe8b0', '#8fe0f0', '#c9f5d8'] },
	ink: { name: 'Black', dye: ['#1b1b1f', '#0b0b0d', '#4a4a52', '#77777f', '#a6a6ad'] }
} satisfies Record<string, { name: string; dye: Dye | null }>;
export type PaperId = keyof typeof PAPERS;
/** One of those, or five colours of somebody's own as `packed` has them: the light they chose for the app. */
export type Paper = PaperId | (string & {});
const isOne = (asked: string): asked is PaperId => Object.hasOwn(PAPERS, asked);
export const paperAsked = (asked: string | null | undefined): Paper => (asked && (isOne(asked) || unpacked(asked)) ? asked : 'own');
/** Its colours, when they are not the reader's own. */
export const dyeOn = (paper: Paper): Dye | null => (isOne(paper) ? PAPERS[paper].dye : unpacked(paper));

/** Three inks to draw with on it: whatever is counted is drawn in the colours of the reader's paper, only brighter. */
export function inksOf(paper: Paper, seed: string, dye: Dye | null | undefined): [string, string, string] {
	const [field, , , tint, warm] = dyeOn(paper) ?? dye ?? quiet(seed);
	return [vivid(field), vivid(tint), vivid(warm)];
}
/** Those, spread over so many steps. */
export const spread = (three: readonly string[], steps: number): string[] =>
	Array.from({ length: steps }, (_, i) => {
		const along = (i / Math.max(1, steps - 1)) * (three.length - 1);
		const from = Math.min(three.length - 2, Math.floor(along));
		return onTheWay(three[from], three[from + 1], along - from);
	});

/* ── What is on it ──────────────────────────────────────────────────────── */

const n = (value: number) => value.toLocaleString('en-GB');
export interface Figure { id: IconId; value: string; /** Said small, after it. */ unit?: string; label: string }
/** Everything that is counted, what counts for most first. With `of` at nothing there is nothing to say. */
function counted(y: Year): (Figure & { of: number })[] {
	const { books, essays, reading, days, people } = y;
	const time = lasting(minutes(y));
	const hour = usualHour(y);
	return [
		{ id: 'books', of: books.finished, value: undefined, unit: undefined, label: books.finished === 1 ? 'book' : 'books' },
		{ id: 'pages', of: books.pages, label: 'pages' },
		{ id: 'time', of: time.n, label: time.unit },
		{ id: 'days', of: days.active, label: days.active === 1 ? 'day here' : 'days here' },
		{ id: 'streak', of: days.streak && days.streak.days > 1 ? days.streak.days : 0, label: 'days in a row' },
		{ id: 'hour', of: hour === null ? 0 : 1, value: hour === null ? '' : clockAt(hour).split(' ')[0], unit: hour === null ? '' : clockAt(hour).split(' ')[1], label: 'busiest hour' },
		{ id: 'wrote', of: essays.published, label: essays.published === 1 ? 'essay written' : 'essays written' },
		{ id: 'read', of: reading.essays, label: reading.essays === 1 ? 'essay read' : 'essays read' },
		{ id: 'stars', of: books.averageRating ?? 0, value: books.averageRating?.toFixed(1), label: 'stars on average' },
		{ id: 'heard', of: people.heard, label: people.heard === 1 ? 'like or comment' : 'likes, comments' },
		{ id: 'authors', of: books.authors, label: books.authors === 1 ? 'author' : 'authors' },
		{ id: 'followers', of: people.followers, label: people.followers === 1 ? 'new follower' : 'new followers' },
		{ id: 'reviews', of: books.reviews, label: books.reviews === 1 ? 'review written' : 'reviews written' },
		{ id: 'comments', of: people.comments, label: people.comments === 1 ? 'comment written' : 'comments written' },
		{ id: 'liked', of: books.liked, label: books.liked === 1 ? 'book liked' : 'books liked' },
		{ id: 'again', of: books.rereads, label: books.rereads === 1 ? 'book read again' : 'books read again' }
	].map(({ id, of, value, unit, label }) => ({ id: id as IconId, of, value: value ?? n(of), unit, label }));
}
/** Those there is something to say about, all of them. */
export const counts = (y: Year): Figure[] => counted(y).filter(({ of }) => of);
/** Nine figures, or six: never a row that is not full. */
export function figures(y: Year): Figure[] {
	const all = counted(y);
	const some = all.filter(({ of }) => of);
	// A year that has only begun has the first of the others too, at nothing.
	const rest = all.filter(({ of, value }) => !of && value === '0');
	const shown = some.length < 6 ? [...some, ...rest].slice(0, 6) : some.slice(0, Math.min(9, some.length - (some.length % 3)));
	return shown.map(({ id, value, unit, label }) => ({ id, value, unit, label }));
}

/** Those that stand in front of the figures of the year: the best, and then the latest. */
export function standing({ books }: Year, most = 5): YearBook[] {
	const seen = new Set<string>();
	return [...books.best, ...books.all].filter(({ bookId }) => !seen.has(bookId) && seen.add(bookId)).slice(0, most);
}

/** The year as one long shelf: a book for every week, 0 to 1 tall, and where each month begins. Null when there is no calendar. */
export function weeksOf(y: Year): { weeks: number[]; months: { week: number; name: string }[] } | null {
	const { year, days: { calendar } } = y;
	if (!year || !calendar) return null;
	const begin = Date.UTC(year, 0, 1);
	const first = (new Date(begin).getUTCDay() + 6) % 7;
	const weekOf = (time: number) => Math.floor((first + (time - begin) / 86_400_000) / 7);
	const sums = Array<number>(weekOf(Date.UTC(year, 11, 31)) + 1).fill(0);
	for (const [day, things] of Object.entries(calendar)) sums[weekOf(Date.parse(day))] += things;
	const most = Math.max(1, ...sums);
	const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((name, m) => ({ name, week: weekOf(Date.UTC(year, m, 1)) }));
	return { weeks: sums.map((n) => (n ? 0.3 + 0.7 * Math.sqrt(n / most) : 0)), months };
}

/** Those that stand on the shelf in front of the figures: the best show their front, and the others stand on either side of them. */
export function shelfOf(y: Year, fronts = 3, sides = 4): { book: YearBook; faced: boolean }[] {
	const all = standing(y, fronts + sides * 2);
	const others = all.slice(fronts).map((book) => ({ book, faced: false }));
	const half = Math.ceil(others.length / 2);
	return [...others.slice(0, half), ...all.slice(0, fronts).map((book) => ({ book, faced: true })), ...others.slice(half)];
}

/** Every day of it. */
export const spanOf = (year: number) => `1 Jan to 31 Dec ${year}`;
