import type { Year, YearBook } from '$lib/api/schema';
import type { Dye } from './dye';
import { inks } from './marble';
import { clockAt, lasting, minutes, recordsOf, usualHour } from '$lib/year';

/** What stands on the last slide of a year, for the screen and for the picture of it alike. */

/* ── Its paper ──────────────────────────────────────────────────────────── */

/** The marbled sheet behind it: the reader's own, or in other colours. In the order of the dye. */
export const PAPERS = {
	own: { name: 'Yours', dye: null },
	sea: { name: 'Sea', dye: ['#0a63ff', '#0532cf', '#6fbcff', '#b9a0ff', '#ffb06e'] },
	moss: { name: 'Moss', dye: ['#00a071', '#005c5c', '#7fe8b0', '#c9f08e', '#ffd070'] },
	ember: { name: 'Ember', dye: ['#ff7f24', '#d93a1c', '#ffc27a', '#ff9dc4', '#ffe9b0'] },
	rose: { name: 'Rose', dye: ['#ee3f7c', '#a3146a', '#ff9dba', '#d3a0ff', '#ffb765'] },
	iris: { name: 'Iris', dye: ['#3a2fc0', '#130d55', '#8a8cff', '#dc9bff', '#ff9270'] },
	ink: { name: 'Black', dye: ['#1b1b1f', '#0b0b0d', '#4a4a52', '#77777f', '#a6a6ad'] }
} satisfies Record<string, { name: string; dye: Dye | null }>;
export type PaperId = keyof typeof PAPERS;
export const paperAsked = (asked: string | null | undefined): PaperId => (asked && Object.hasOwn(PAPERS, asked) ? (asked as PaperId) : 'own');

/** The three light colours of it, spread over so many steps: what is lit on the card is lit in these. */
export function tintsOf(paper: PaperId, seed: string, dye: Dye | null | undefined, steps: number): string[] {
	const three = (PAPERS[paper].dye ?? dye ?? inks(seed)).slice(2, 5).map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
	return Array.from({ length: steps }, (_, i) => {
		const along = (i / Math.max(1, steps - 1)) * 2;
		const [from, to, part] = [three[Math.min(1, Math.floor(along))], three[Math.min(1, Math.floor(along)) + 1], along - Math.min(1, Math.floor(along))];
		// A little nearer to white, since they are small on black.
		return `rgb(${from.map((v, n) => Math.round((v + (to[n] - v) * part) * 0.8 + 51)).join(',')})`;
	});
}

/* ── What is on it ──────────────────────────────────────────────────────── */

const n = (value: number) => value.toLocaleString('en-GB');
/** Nine figures, or six, or three: what counts for most first, and never a row that is not full. */
export function figures(y: Year): { value: string; /** Said small, after it. */ unit?: string; label: string }[] {
	const { books, essays, reading, days, people } = y;
	const time = lasting(minutes(y));
	const hour = usualHour(y);
	const all = [
		{ of: books.finished, value: undefined, unit: undefined, label: books.finished === 1 ? 'book' : 'books' },
		{ of: books.pages, label: 'pages' },
		{ of: time.n, label: time.unit },
		{ of: days.active, label: days.active === 1 ? 'day here' : 'days here' },
		{ of: days.streak && days.streak.days > 1 ? days.streak.days : 0, label: 'days in a row' },
		{ of: hour === null ? 0 : 1, value: hour === null ? '' : clockAt(hour).split(' ')[0], unit: hour === null ? '' : clockAt(hour).split(' ')[1], label: 'busiest hour' },
		{ of: essays.published, label: essays.published === 1 ? 'essay written' : 'essays written' },
		{ of: reading.essays, label: reading.essays === 1 ? 'essay read' : 'essays read' },
		{ of: books.averageRating ?? 0, value: books.averageRating?.toFixed(1), label: 'stars on average' },
		{ of: people.heard, label: people.heard === 1 ? 'like or comment' : 'likes, comments' },
		{ of: books.authors, label: books.authors === 1 ? 'author' : 'authors' },
		{ of: people.followers, label: people.followers === 1 ? 'new follower' : 'new followers' }
	].flatMap(({ of, value, unit, label }) => (of ? [{ value: value ?? n(of), unit, label }] : []));
	return all.slice(0, Math.min(9, all.length < 3 ? all.length : all.length - (all.length % 3)));
}

export interface Ranking {
	name: string;
	/** `kind` is said before it, and `more` after. */
	rows: { what: string; kind?: string; more?: string }[];
}
/** Two short lists that stand side by side: whom they read, and which book was the most of something. */
export function rankings(y: Year): Ranking[] {
	const authors = y.books.topAuthors.slice(0, 5).map(({ author, books }) => ({ what: author, more: n(books) }));
	const records = recordsOf(y, 5).map(({ kind, book }) => ({ what: book.title, kind }));
	return [
		{ name: 'Authors', rows: authors },
		{ name: 'Books', rows: records }
	].filter(({ rows }) => rows.length > 1);
}

/** Those that stand in front of the figures of the year: the best, and then the latest. */
export function standing({ books }: Year, most = 5): YearBook[] {
	const seen = new Set<string>();
	return [...books.best, ...books.all].filter(({ bookId }) => !seen.has(bookId) && seen.add(bookId)).slice(0, most);
}

/** Every day of a year in weeks from Monday down, and how full each was, 0 to 1. */
export function weeksOf(y: Year): { weeks: number; days: { week: number; day: number; level: number }[]; months: { week: number; name: string }[] } | null {
	const { year, days: { calendar } } = y;
	if (!year || !calendar || !Object.keys(calendar).length) return null;
	const first = (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;
	const long = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
	const most = Math.max(...Object.values(calendar));
	const days = Array.from({ length: long }, (_, d) => {
		const things = calendar[new Date(Date.UTC(year, 0, 1 + d)).toISOString().slice(0, 10)] ?? 0;
		return { week: Math.floor((first + d) / 7), day: (first + d) % 7, level: things ? 0.55 + 0.45 * Math.sqrt(things / most) : 0 };
	});
	const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((name, m) => ({ name, week: days[(Date.UTC(year, m, 1) - Date.UTC(year, 0, 1)) / 86_400_000].week }));
	return { weeks: Math.ceil((first + long) / 7), days, months };
}

/** Every day of it. */
export const spanOf = (year: number) => `1 Jan to 31 Dec ${year}`;
