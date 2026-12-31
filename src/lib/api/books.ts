/**
 * Book metadata from Open Library. The website goes through /api/books/*, which caches at the edge;
 * the Android app has no server and calls Open Library itself. Both run the same functions below.
 */
import { net } from '$lib/offline/net.svelte';
import { isNativeApp } from '$lib/native';

const OPEN_LIBRARY = 'https://openlibrary.org';
const FIELDS = 'key,title,author_name,author_key,author_alternative_name,cover_i,first_publish_year,edition_count,readinglog_count';
/** Slow to gather for a whole search, quick for books named by id. */
const EDITIONS = 'editions,editions.title,editions.language,editions.cover_i';
const DETAIL_FIELDS = `${FIELDS},${EDITIONS},subject,number_of_pages_median`;

export interface BookSummary {
	olid: string;
	title: string;
	author: string | null;
	/** Open Library's id for the first author, when there is one. */
	authorId?: string | null;
	coverI: number | null;
	year: number | null;
	editions: number | null;
}

export interface BookDetails extends BookSummary {
	/** The title the work was written under, when it is shown under an English one. */
	originalTitle?: string | null;
	subjects: string[];
	pages: number | null;
	description: string | null;
}

export type BookSort = '' | 'popular' | 'new' | 'old';
export const BOOK_SORTS: Record<BookSort, string> = { '': 'Best match', popular: 'Most read', new: 'Newest', old: 'Oldest' };
export const bookSort = (raw: string | null | undefined): BookSort => (raw && Object.hasOwn(BOOK_SORTS, raw) ? (raw as BookSort) : '');
const SOLR_SORT: Record<BookSort, string> = { '': '', popular: 'readinglog', new: 'new', old: 'old' };

export interface BookResults {
	total: number;
	page: number;
	hasMore: boolean;
	items: BookSummary[];
	/** Nothing matched as typed; these are the nearest. */
	near?: boolean;
}

export interface BookAuthor {
	id: string;
	name: string;
	bio: string | null;
	born: string | null;
	died: string | null;
	photo: string | null;
	books: BookResults;
}

export class BookError extends Error {
	constructor(
		readonly kind: 'notFound' | 'unavailable',
		message: string
	) {
		super(message);
	}
}

export const normalizeAuthorId = (raw: string | null | undefined): string | null =>
	/(?:^|\/)(OL\d{1,10}A)(?!\w)/i.exec((typeof raw === 'string' ? raw : '').trim())?.[1].toUpperCase() ?? null;

/** `/works/OL1867039W`, `OL1867039W` or a pasted URL, reduced to the bare id. */
export function normalizeOlid(raw: string | null | undefined): string | null {
	return /(?:^|\/)(OL\d{1,10}[A-Z])(?![\w])/i.exec((typeof raw === 'string' ? raw : '').trim())?.[1].toUpperCase() ?? null;
}

export function coverUrl(coverI: number | null | undefined, size: 'S' | 'M' | 'L' = 'M'): string | null {
	return coverI && Number.isSafeInteger(coverI) && coverI > 0 ? `https://covers.openlibrary.org/b/id/${coverI}-${size}.jpg` : null;
}

/** The same stored cover at another size. Logs keep a URL, not a cover id. */
export function resizeCover(url: string | null | undefined, size: 'S' | 'M' | 'L'): string | null {
	return url ? url.replace(/^http:/, 'https:').replace(/-[SML](\.jpg)/, `-${size}$1`) : null;
}

export function coverIndex(url: string | null | undefined): number | null {
	const match = /\/b\/id\/(\d+)/.exec(url ?? '');
	const id = Number(match?.[1]);
	return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** The cover most readers here know a book by. The catalogue may well put that of another edition first. */
export function usualCover(logs: readonly { coverUrl: string | null }[]): number | null {
	const times = new Map<number, number>();
	for (const { coverUrl } of logs) {
		const id = coverIndex(coverUrl);
		if (id) times.set(id, (times.get(id) ?? 0) + 1);
	}
	// The first of the most frequent ones, as sorting keeps the order of equals.
	return [...times].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

interface Doc {
	key?: string;
	title?: string;
	author_name?: string[];
	author_key?: string[];
	author_alternative_name?: string[];
	cover_i?: number;
	first_publish_year?: number;
	edition_count?: number;
	readinglog_count?: number;
	subject?: string[];
	number_of_pages_median?: number;
	editions?: { docs?: { title?: string; language?: string[]; cover_i?: number }[] };
}

/** Lower case, no accents, words only. */
export const fold = (text: string): string =>
	text
		.normalize('NFKD')
		.replace(/[\u0300-\u036f'’]/g, '')
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();
const latin = (text: string) => !/[^\u0000-\u024f\u1e00-\u1eff\u2000-\u206f]/.test(text);

/** Fewer editions than this and a work is unlikely to have a translation worth asking about. */
const TRANSLATED = 10;

/**
 * Works whose best English edition, as the index has it, is another book altogether, or none: Kant's first
 * Critique comes back as his third, and Being and Time as a book of essays. The title, and a cover that has it.
 */
const KNOWN: Record<string, [title: string, coverI?: number]> = {
	OL99844W: ['Critique of Pure Reason', 8462052],
	OL77609W: ['Being and Time', 15221434],
	OL35989W: ['Ethics', 103390],
	OL98130W: ['Thus Spoke Zarathustra', 11161281],
	OL98156W: ['The Gay Science'],
	OL608737W: ['The Foundations of Arithmetic', 595115],
	OL608739W: ['The Foundations of Arithmetic', 595115],
	OL1183657W: ['The World as Will and Representation', 308780],
	OL678515W: ['Phenomenology of Spirit', 4884275],
	OL1230601W: ['The Myth of Sisyphus', 12726570],
	OL1445824W: ['The Ego and Its Own']
};
const known = (doc: Doc) => KNOWN[normalizeOlid(doc.key) ?? ''] as (typeof KNOWN)[string] | undefined;

/**
 * A work is filed under the title it was written with, so "Crime and Punishment" comes back in
 * Russian. Asked for English, the index also names the best English edition; its title is used when
 * the two have no word in common. Obscure works are left alone: their editions are badly catalogued.
 */
function englishTitle(doc: Doc): { title: string; coverI: number | null } | null {
	if (!doc.editions) return null;
	const [name, coverI = null] = known(doc) ?? [];
	if (name) return fold(name) === fold(doc.title ?? '') ? null : { title: name, coverI };
	const edition = doc.editions.docs?.[0];
	if (typeof edition?.title !== 'string' || !Array.isArray(edition.language)) return null;
	const title = edition.title.replace(/[\s.,;:/]+$/, '');
	if (!title || !doc.title || !edition?.language?.includes('eng') || (doc.edition_count ?? 0) < TRANSLATED) return null;
	const words = new Set(fold(doc.title).split(' '));
	if (latin(doc.title) && fold(title).split(' ').some((w) => w.length > 2 && words.has(w))) return null;
	if (fold(title) === fold(doc.title)) return null;
	return { title: title[0].toUpperCase() + title.slice(1), coverI: edition.cover_i && edition.cover_i > 0 ? edition.cover_i : null };
}

/** "Фёдор Достоевский" as English readers know him: the commonest Latin spelling among his aliases. */
export function latinName(name: string, aliases: string[] = []): string {
	if (latin(name)) return name;
	const known = aliases.map((a) => a.trim()).filter((a) => latin(a) && /^\p{Lu}[\p{L}.'’-]+(?: \p{Lu}[\p{L}.'’-]+)+$/u.test(a));
	if (!known.length) return name;
	const tally = (pick: (parts: string[]) => string) => {
		const n = new Map<string, number>();
		for (const alias of known) {
			const word = pick(alias.split(' '));
			n.set(word, (n.get(word) ?? 0) + 1);
		}
		return n;
	};
	const [first, last] = [tally((p) => p[0]), tally((p) => p[p.length - 1])];
	const score = (alias: string) => {
		const parts = alias.split(' ');
		return first.get(parts[0])! + last.get(parts[parts.length - 1])! - parts.length * 2;
	};
	return known.reduce((best, alias) => (score(alias) > score(best) ? alias : best));
}

function toSummary(doc: Doc): (BookSummary & { originalTitle: string | null }) | null {
	const olid = normalizeOlid(doc.key);
	if (!olid?.endsWith('W') || !doc.title?.trim()) return null;
	const english = englishTitle(doc);
	const authors = [...new Set(doc.author_name)].slice(0, 2);
	// The aliases of all authors come in one heap, so they can only be trusted when there is one.
	if (doc.author_name?.length === 1) authors[0] = latinName(authors[0], doc.author_alternative_name);
	return {
		olid,
		title: english?.title ?? doc.title,
		originalTitle: english ? doc.title : null,
		author: authors.join(', ') || null,
		authorId: normalizeAuthorId(doc.author_key?.[0]),
		coverI: english?.coverI ?? (doc.cover_i && doc.cover_i > 0 ? doc.cover_i : null),
		year: doc.first_publish_year ?? null,
		editions: doc.edition_count ?? null
	};
}

const plainQuery = (raw: string): string =>
	raw
		.trim()
		.slice(0, 200)
		.replace(/[+!(){}[\]^"~*?:\\/|&]/g, ' ')
		.replace(/(^|\s)-+/g, '$1')
		.replace(/\b(AND|OR|NOT)\b/g, (word) => word.toLowerCase())
		.replace(/\s+/g, ' ')
		.trim();

/** An id or an ISBN names one book; anything else is words. */
function exactQuery(raw: string): string | null {
	const text = raw.trim();
	const olid = normalizeOlid(text);
	if (olid?.endsWith('W')) return `key:/works/${olid}`;
	const digits = text.replace(/[\s-]/g, '');
	return /^(?:97[89]\d{10}|\d{9}[\dX])$/i.test(digits) ? `isbn:${digits.toUpperCase()}` : null;
}

/**
 * Open Library's default search ranks titles and authors well but only knows whole words, so
 * "harry pot" finds colouring books. The last word is therefore taken as unfinished.
 * Alone, a word is not: "dune*" ranks Jane Eyre first.
 */
export function toSolrQuery(raw: string): string {
	const exact = exactQuery(raw);
	if (exact) return exact;
	const text = plainQuery(raw);
	const words = text.split(' ');
	const last = words[words.length - 1];
	return words.length > 1 && /^\p{L}{3,}$/u.test(last) ? `(${text}) OR (${text}*)` : text;
}

/** How alike two words are, 0 to 1, by the slips it takes to turn one into the other. */
export function likeness(a: string, b: string): number {
	if (!a || !b) return 0;
	if (a === b) return 1;
	if (a.length < b.length) [a, b] = [b, a];
	// Only a transposition reaches two rows back. Memory is linear in the shorter title.
	const width = b.length + 1;
	let older = new Uint32Array(width);
	let previous = Uint32Array.from({ length: width }, (_, i) => i);
	let row = new Uint32Array(width);
	for (let i = 1; i <= a.length; i++) {
		row[0] = i;
		for (let j = 1; j < width; j++) {
			row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + Number(a[i - 1] !== b[j - 1]));
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
		}
		[older, previous, row] = [previous, row, older];
	}
	return 1 - previous[b.length] / a.length;
}

async function getJson<T>(fetcher: typeof fetch, url: string, timeout = 12_000): Promise<T> {
	let response: Response;
	try {
		response = await fetcher(url, { signal: AbortSignal.timeout(timeout) });
	} catch {
		throw new BookError('unavailable', 'The book catalogue is not answering. Try again in a moment.');
	}
	if (response.status === 404) throw new BookError('notFound', 'That is not in the catalogue.');
	if (!response.ok) throw new BookError('unavailable', 'The book catalogue is having trouble. Try again in a moment.');
	try {
		const data: unknown = await response.json();
		if (data && typeof data === 'object' && !Array.isArray(data)) return data as T;
	} catch {
		// A connection can fail after the headers arrive.
	}
	throw new BookError('unavailable', 'The book catalogue returned an incomplete answer. Try again.');
}

const wordsOf = (raw: unknown): string[] => Array.isArray(raw)
	? raw.filter((s): s is string => typeof s === 'string' && !!s.trim()).map(s => s.trim()) : [];
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

/** A bad row in the public index must not take the rest of a search down with it. */
function cleanDoc(doc: Doc): Doc {
	return {
		...doc,
		title: typeof doc.title === 'string' ? doc.title.trim() : undefined,
		author_name: wordsOf(doc.author_name),
		author_alternative_name: wordsOf(doc.author_alternative_name),
		author_key: wordsOf(doc.author_key),
		cover_i: positive(doc.cover_i) ? doc.cover_i : undefined,
		first_publish_year: Number.isSafeInteger(doc.first_publish_year) ? doc.first_publish_year : undefined,
		edition_count: positive(doc.edition_count) ? doc.edition_count : undefined,
		readinglog_count: positive(doc.readinglog_count) ? doc.readinglog_count : undefined,
		number_of_pages_median: positive(doc.number_of_pages_median) ? doc.number_of_pages_median : undefined,
		subject: Array.isArray(doc.subject) ? wordsOf(doc.subject) : undefined
	};
}

const solr = (fetcher: typeof fetch, q: string, { page = 1, limit = 24, sort = '', fields = FIELDS, timeout = 12_000 } = {}) =>
	getJson<{ numFound?: number; docs?: Doc[] }>(
		fetcher,
		`${OPEN_LIBRARY}/search.json?${new URLSearchParams({ q, page: String(page), limit: String(limit), lang: 'en', ...(sort ? { sort } : {}), fields })}`,
		timeout
	).then(({ docs, numFound }) => {
		if (!Array.isArray(docs)) throw new BookError('unavailable', 'The book catalogue returned an incomplete answer. Try again.');
		const valid = docs.filter(doc => doc && normalizeOlid(doc.key)?.endsWith('W')).map(cleanDoc);
		return { docs: valid, numFound: positive(numFound) ? numFound : valid.length, received: docs.length };
	});

/** Adds English editions to works that may be filed under another language. Best effort: the original titles will do. */
async function translated(fetcher: typeof fetch, docs: Doc[], query = ''): Promise<BookSummary[]> {
	const asked = new Set(fold(query).split(' '));
	// A title that repeats what was typed is one the reader can read. One without letters has no language.
	const typed = (title: string) => fold(title).split(' ').every((w) => asked.has(w));
	const foreign = docs.filter((d) => known(d) ? !typed(d.title ?? '') :
		(d.edition_count ?? 0) >= TRANSLATED && d.title && /\p{L}/u.test(d.title) && !(latin(d.title) && fold(d.title).split(' ').some((w) => w.length > 3 && asked.has(w)))
	);
	if (foreign.length) {
		const q = foreign.map((d) => `key:"${d.key}"`).join(' OR ');
		const found = await solr(fetcher, q, { limit: foreign.length, fields: `key,${EDITIONS}`, timeout: 3000 }).catch(() => null);
		const editions = new Map(found?.docs?.map((d) => [d.key, d.editions]));
		for (const doc of foreign) doc.editions = editions.get(doc.key);
	}
	const seen = new Set<string>();
	return docs.map(toSummary).filter((b): b is BookSummary & { originalTitle: string | null } => !!b && !seen.has(b.olid) && !!seen.add(b.olid));
}

/** Straight to Open Library. */
export async function openLibrarySearch(fetcher: typeof fetch, raw: string, page = 1, sort: BookSort = '', limit = 24): Promise<BookResults> {
	const q = toSolrQuery(raw);
	if (!q) return { total: 0, page, hasMore: false, items: [] };
	const data = await solr(fetcher, q, { page, limit, sort: SOLR_SORT[sort] });
	const docs = data.docs;
	const total = data.numFound;
	const hasMore = data.received === limit && page * limit < total;
	if (page === 1 && !exactQuery(raw) && total < 40) {
		const near = await nearby(fetcher, raw, docs).catch(() => []);
		// "tolki" does match something: a Swedish sports club. What the reader means belongs above it.
		if (near.length) {
			return { total: total + near.length, page, hasMore, items: await translated(fetcher, [...near, ...docs], raw), near: !docs.length };
		}
	}
	return { total, page, hasMore, items: await translated(fetcher, docs, raw) };
}

/**
 * The index has no spelling correction. For a search that found little: books with any of the words,
 * and books whose words begin the same way, kept if they resemble what was typed.
 */
async function nearby(fetcher: typeof fetch, raw: string, have: Doc[]): Promise<Doc[]> {
	const words = fold(plainQuery(raw)).split(' ').filter((w) => /^\p{L}{3,}$/u.test(w)).slice(0, 6);
	if (!words.length) return [];
	const queries =
		words.length === 1
			? [...new Set([words[0], words[0].slice(0, 4)])].map((w) => `title:${w}* OR author:${w}*`)
			: [words.join(' OR '), words.map((w) => `${w.slice(0, 3)}*`).join(' AND ')];
	const found = await Promise.allSettled(queries.map((q) => solr(fetcher, q, { limit: 40, sort: 'readinglog', timeout: 6000 })));
	const seen = new Set(have.map((d) => d.key));
	return found
		.flatMap((r) => (r.status === 'fulfilled' ? (r.value.docs ?? []) : []))
		.filter((d) => !seen.has(d.key) && seen.add(d.key))
		.map((doc) => {
			const names = fold(`${doc.title} ${doc.author_name?.join(' ') ?? ''}`).split(' ');
			// Half-typed is as good as right.
			const best = words.map((w) => Math.max(...names.map((n) => (n.startsWith(w) ? 1 : likeness(w, n)))));
			return { doc, worst: Math.min(...best), score: best.reduce((a, b) => a + b, 0) / best.length };
		})
		// With results in hand only a completion is worth adding; with none, a slip per word is forgiven.
		.filter(({ worst, score }) => (have.length ? score === 1 : score >= 0.72 && worst >= 0.55))
		.sort((a, b) => rank(b) - rank(a))
		.slice(0, 12)
		.map(({ doc }) => doc);
}
const rank = ({ doc, score }: { doc: Doc; score: number }) => score + Math.log10((doc.readinglog_count ?? 0) + 1) * 0.06;

export async function openLibraryAuthor(fetcher: typeof fetch, id: string, page = 1, sort: BookSort = 'popular'): Promise<BookAuthor> {
	const limit = 24;
	const [person, works] = await Promise.all([
		getJson<{ name?: string; personal_name?: string; alternate_names?: string[]; bio?: string | { value?: string }; birth_date?: string; death_date?: string; photos?: number[] }>(
			fetcher,
			`${OPEN_LIBRARY}/authors/${id}.json`
		),
		solr(fetcher, `author_key:${id}`, { page, limit, sort: SOLR_SORT[sort] || 'readinglog' })
	]);
	const [name] = wordsOf([person.name, person.personal_name]);
	if (!name) throw new BookError('notFound', 'There is no such author in the catalogue.');
	const photo = Array.isArray(person.photos) ? person.photos.find(positive) : null;
	const total = works.numFound ?? 0;
	return {
		id,
		name: latinName(name, wordsOf(person.alternate_names)),
		bio: cleanDescription(typeof person.bio === 'string' ? person.bio : person.bio?.value),
		born: person.birth_date ?? null,
		died: person.death_date ?? null,
		photo: photo ? `https://covers.openlibrary.org/a/id/${photo}-M.jpg` : null,
		books: { total, page, hasMore: works.received > 0 && page * limit < total, items: await translated(fetcher, works.docs ?? []) }
	};
}

export async function openLibraryBook(fetcher: typeof fetch, olid: string): Promise<BookDetails> {
	if (olid.endsWith('M')) {
		// An edition. Reviews belong to the work it is an edition of.
		const edition = await getJson<{ works?: { key: string }[] }>(fetcher, `${OPEN_LIBRARY}/books/${olid}.json`);
		const work = Array.isArray(edition.works) ? edition.works.map(item => normalizeOlid(item?.key)).find(id => id?.endsWith('W')) : null;
		if (!work?.endsWith('W')) throw new BookError('notFound', 'There is no such book in the catalogue.');
		return openLibraryBook(fetcher, work);
	}
	if (!olid.endsWith('W')) throw new BookError('notFound', 'There is no such book in the catalogue.');

	// The index knows the author, cover and year; only the work record has a description.
	const [index, work] = await Promise.allSettled([
		solr(fetcher, `key:/works/${olid}`, { limit: 1, fields: DETAIL_FIELDS }),
		getJson<{ title?: string; description?: string | { value?: string }; covers?: number[]; subjects?: string[] }>(
			fetcher,
			`${OPEN_LIBRARY}/works/${olid}.json`
		)
	]);
	const doc = index.status === 'fulfilled' ? index.value.docs.find(item => normalizeOlid(item.key) === olid) : undefined;
	const record = work.status === 'fulfilled' ? work.value : undefined;
	const summary = doc && toSummary(doc);
	const [title] = wordsOf([record?.title]);
	if (!summary && !title) {
		const cause = work.status === 'rejected' ? work.reason : index.status === 'rejected' ? index.reason : null;
		throw cause instanceof BookError ? cause : new BookError('notFound', 'There is no such book in the catalogue.');
	}

	const cover = Array.isArray(record?.covers) ? record.covers.find(positive) : null;
	const description = typeof record?.description === 'string' ? record.description : record?.description?.value;
	return {
		...(summary ?? {
			olid,
			title,
			author: null,
			year: null,
			editions: null
		}),
		coverI: summary?.coverI ?? cover ?? null,
		subjects: [...new Set(doc?.subject?.length ? doc.subject : wordsOf(record?.subjects))]
			.filter((s) => s.length <= 32 && !/[:=_]/.test(s))
			.slice(0, 8),
		pages: doc?.number_of_pages_median ?? null,
		description: cleanDescription(description)
	};
}

/** So many books can be asked about in one go. */
export const MOST_AT_ONCE = 50;
/** How many pages each has, by id: the middle one of its editions. Left out where nobody has counted. */
export async function openLibraryPages(fetcher: typeof fetch, olids: readonly string[], timeout = 12_000): Promise<Record<string, number>> {
	const works = [...new Set(olids.filter((id) => /^OL\d+W$/.test(id)))].slice(0, MOST_AT_ONCE);
	if (!works.length) return {};
	const { docs = [] } = await solr(fetcher, works.map((id) => `key:/works/${id}`).join(' OR '), { limit: works.length, fields: 'key,number_of_pages_median', timeout });
	return Object.fromEntries(docs.flatMap((doc) => {
		const id = normalizeOlid(doc.key);
		return id && works.includes(id) && doc.number_of_pages_median ? [[id, doc.number_of_pages_median]] : [];
	}));
}

/** Descriptions are wiki text: source notes, bare links and markdown leak into them. */
function cleanDescription(raw: string | undefined): string | null {
	if (typeof raw !== 'string' || !raw) return null;
	const text = raw
		.replace(/\r/g, '')
		.replace(/<br\s*\/?>|<\/p>/gi, '\n')
		.replace(/<[^<>]{1,200}>/g, '')
		.replace(/\\?\[\d+\\?\]/g, '')
		.replace(/\\([[\]*_()])/g, '$1')
		.split(/\n\s*(?:-{3,}|\*{3,})|\(\[source\]|\[Source\]/i)[0]
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/\[([^\]]*)\]\[\d+\]/g, '$1')
		.replace(/\(https?:[^)\s]*\)/g, '')
		.replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, '$1')
		.replace(/^\s*\(?from wikipedia[:)]*\s*/i, '')
		.trim();
	return text ? text.slice(0, 3000) : null;
}

/** What the app calls. */
export function searchBooks(fetcher: typeof fetch, query: string, page = 1, sort: BookSort = ''): Promise<BookResults> {
	if (isNativeApp()) return openLibrarySearch(fetcher, query, page, sort);
	const params = new URLSearchParams({ q: query.trim().toLowerCase(), page: String(page), ...(sort ? { sort } : {}) });
	return getJson(fetcher, `/api/books/search?${params}`);
}

export function getBook(fetcher: typeof fetch, olid: string): Promise<BookDetails> {
	const read = (): Promise<BookDetails> => (isNativeApp() ? openLibraryBook(fetcher, olid) : getJson(fetcher, `/api/books/${olid}`));
	return typeof window === 'undefined' ? read() : net.remember('book', olid, read);
}

export function getPages(fetcher: typeof fetch, olids: readonly string[]): Promise<Record<string, number>> {
	if (isNativeApp()) return openLibraryPages(fetcher, olids);
	return getJson(fetcher, `/api/books/pages?ids=${olids.join(',')}`);
}

export function getAuthor(fetcher: typeof fetch, id: string, page = 1, sort: BookSort = 'popular'): Promise<BookAuthor> {
	if (isNativeApp()) return openLibraryAuthor(fetcher, id, page, sort);
	return getJson(fetcher, `/api/books/author/${id}?${new URLSearchParams({ page: String(page), sort })}`);
}
