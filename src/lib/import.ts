/** Reading histories from elsewhere: Goodreads, StoryGraph, and our own export. */
import { fold, likeness, normalizeOlid, type BookSummary } from '$lib/api/books';
import type { ImportItem } from '$lib/api/mutations';

/** One line of the file, before it is known which book in the catalogue it means. */
export interface Row extends Omit<ImportItem, 'bookId' | 'coverI'> {
	/** Our own export says exactly which book. */
	bookId: string | null;
	isbn: string | null;
}
export interface Reading {
	source: string;
	rows: Row[];
	/** Books given up on. There is no place for them here, and calling them read would be untrue. */
	unfinished: number;
}

export function parseCsv(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let quoted = false;
	const end = () => {
		row.push(cell);
		cell = '';
	};
	const source = text.replace(/^\uFEFF/, '');
	for (let i = 0; i < source.length; i++) {
		const c = source[i];
		if (quoted) {
			if (c !== '"') cell += c;
			else if (source[i + 1] === '"') cell += source[++i];
			else quoted = false;
		} else if (c === '"') quoted = true;
		else if (c === ',') end();
		else if (c === '\n' || c === '\r') {
			if (c === '\r' && source[i + 1] === '\n') i++;
			end();
			rows.push(row);
			row = [];
		} else cell += c;
	}
	if (cell || row.length) {
		end();
		rows.push(row);
	}
	return rows.filter((r) => r.some((c) => c.trim()));
}

/** 2023/1/5 and 2023-01-05 are both understood; anything vaguer is not a date. */
function day(raw: string | undefined): string | null {
	const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(raw?.trim() ?? '');
	if (!m) return null;
	const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
	const date = new Date(`${iso}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

function stars(raw: string | undefined): number | null {
	const n = Math.round(Number(raw) * 2) / 2;
	return n >= 0.5 && n <= 5 ? n : null;
}

const plain = (html: string): string =>
	html
		.replace(/<br\s*\/?>|<\/p>/gi, '\n')
		.replace(/<[a-z/][^>]*>/gi, '')
		.replace(/&nbsp;/g, ' ')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;/g, "'")
		.replace(/&amp;/g, '&')
		.replace(/\n{3,}/g, '\n\n')
		.trim()
		.slice(0, 5000);

/** "The Two Towers (The Lord of the Rings, #2)" */
const bare = (title: string): string => title.replace(/\s*\([^()]*#[^()]*\)\s*$/, '').trim();

export function readLibrary(text: string): Reading {
	const [head = [], ...lines] = parseCsv(text);
	const at = new Map(head.map((name, i) => [name.trim().toLowerCase(), i]));
	const has = (...names: string[]) => names.every((n) => at.has(n));
	const kind = has('title', 'exclusive shelf') ? 'Goodreads' : has('title', 'read status') ? 'StoryGraph' : has('title', 'open library id') ? 'Tractatus' : null;
	if (!kind) throw new Error('This is not a file we know. Export your library from Goodreads or StoryGraph and choose the CSV file.');

	let unfinished = 0;
	const rows: Row[] = [];
	for (const line of lines) {
		const get = (name: string) => line[at.get(name) ?? -1]?.trim() ?? '';
		const own = (name: string) => (kind === 'Tractatus' ? get(name).replace(/^'(?=[=+\-@])/, '') : get(name));
		const title = bare(own('title'));
		if (!title) continue;
		const base = {
			title: title.slice(0, 300),
			bookAuthor: (own('author') || own('authors').split(',')[0].trim()).replace(/\s+/g, ' ').slice(0, 300) || null,
			year: Number(get('original publication year') || get('year published')) || null,
			rating: stars(get('my rating') || get('star rating')),
			review: plain(own('my review') || own('review')),
			addedAt: day(get('date added')),
			bookId: normalizeOlid(get('open library id')),
			isbn: [get('isbn13'), get('isbn'), get('isbn/uid')].map((v) => v.replace(/[^\dXx]/g, '')).find((v) => /^(\d{13}|\d{9}[\dXx])$/.test(v)) ?? null
		};
		if (kind === 'Goodreads') {
			const shelf = get('exclusive shelf');
			// People add their own exclusive shelves, mostly for books they gave up on.
			if (!['read', 'currently-reading', 'to-read'].includes(shelf)) {
				unfinished++;
				continue;
			}
			rows.push({ ...base, status: shelf === 'read' ? 'read' : shelf === 'to-read' ? 'want' : 'reading', startDate: null, endDate: day(get('date read')), reread: Number(get('read count')) > 1 });
		} else if (kind === 'StoryGraph') {
			const state = get('read status');
			if (!['read', 'currently-reading', 'to-read'].includes(state)) {
				unfinished++;
				continue;
			}
			const last = get('dates read').split(',').at(-1)!.trim();
			const span = /^(\S+?)\s*-\s*(\d{4}\/\S+)$/.exec(last);
			rows.push({ ...base, status: state === 'read' ? 'read' : state === 'to-read' ? 'want' : 'reading', startDate: day(span?.[1]), endDate: day(get('last date read')) ?? day(span?.[2] ?? last), reread: Number(get('read count')) > 1 });
		} else {
			const endDate = day(get('date read'));
			rows.push({ ...base, status: !has('my rating') ? 'want' : endDate ? 'read' : 'reading', startDate: day(get('date started')), endDate, reread: get('reread') === 'yes' });
		}
	}
	return { source: kind, rows, unfinished };
}

const main = (title: string) => fold(title.split(/[:(]/)[0]);
/** Whether a catalogue entry is plausibly the book a line means. */
export function sameBook(row: Pick<Row, 'title' | 'bookAuthor'>, book: Pick<BookSummary, 'title' | 'author'>, trusted = false): boolean {
	const names = Math.max(likeness(fold(row.title), fold(book.title)), likeness(main(row.title), main(book.title)));
	if (!row.bookAuthor || !book.author) return names >= 0.85;
	const surname = fold(row.bookAuthor).split(' ').at(-1)!;
	const writer = fold(book.author).split(' ').some((w) => likeness(w, surname) >= 0.75);
	// A matching number vouches for a title that was translated.
	return trusted ? writer || names >= 0.6 : writer && names >= 0.6;
}

/** Finds the book, by its number first and by its name if that fails. */
export async function findBook(row: Row, search: (query: string) => Promise<BookSummary[]>): Promise<BookSummary | null> {
	if (row.isbn) {
		const hit = (await search(row.isbn)).find((b) => sameBook(row, b, true));
		if (hit) return hit;
	}
	const title = row.title.split(':')[0].trim();
	return (await search(`${title} ${row.bookAuthor ?? ''}`.trim())).find((b) => sameBook(row, b)) ?? null;
}
