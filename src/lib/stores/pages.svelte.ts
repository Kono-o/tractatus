import { SvelteMap } from 'svelte/reactivity';
import { browser } from '$app/environment';
import { MOST_AT_ONCE, getPages, normalizeOlid } from '$lib/api/books';

/**
 * How many pages books have, for how thick they are on a shelf. Few readers say it when they log one, so
 * the catalogue is asked, once for each book: a book does not get longer.
 */
interface Counted { bookId?: string | null; pageCount?: number | null }

const KEY = 'tractatus:pages';
const MOST = 1500;
/** Null for one the catalogue has not counted either, which is asked again another day. */
const known = new SvelteMap<string, number | null>();
if (browser) {
	try {
		for (const [id, n] of Object.entries(JSON.parse(localStorage.getItem(KEY) ?? '{}'))) if (/^OL\d+W$/.test(id) && typeof n === 'number' && Number.isSafeInteger(n) && n > 0) known.set(id, n);
	} catch {
		// Then they are asked for again.
	}
}
function keep(): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...known].filter(([, n]) => n).slice(-MOST))));
	} catch {
		// Without storage it is asked again next time.
	}
}

/** As the reader counted them, or else the catalogue. Null while nobody has. */
export const pagesOf = ({ bookId, pageCount }: Counted): number | null => pageCount ?? known.get(normalizeOlid(bookId) ?? '') ?? null;

const asked = new Map<string, Promise<void>>();
/** Limit catalogue traffic across all shelves, including a freshly imported library. */
const queue: (() => void)[] = [];
let active = 0;
async function batch(ids: string[]): Promise<void> {
	if (active >= 3) await new Promise<void>((start) => queue.push(start));
	else active++;
	try {
		const found = await getPages(fetch, ids);
		for (const id of ids) {
			const n = found[id];
			known.set(id, Number.isSafeInteger(n) && n > 0 ? n : null);
		}
		keep();
	} catch {
		// A later visit can retry this batch.
	} finally {
		for (const id of ids) asked.delete(id);
		const next = queue.shift();
		if (next) next();
		else active--;
	}
}
/** Finds out about those nobody has counted. It is over when there is an answer for each, or none to be had. */
export async function countPages(books: readonly Counted[]): Promise<void> {
	if (!browser) return;
	const ids = [...new Set(books.flatMap(({ bookId, pageCount }) => (pageCount ? [] : (normalizeOlid(bookId) ?? []))))].filter((id) => id.endsWith('W') && !known.has(id));
	const fresh = ids.filter((id) => !asked.has(id)).sort();
	for (let i = 0; i < fresh.length; i += MOST_AT_ONCE) {
		const some = fresh.slice(i, i + MOST_AT_ONCE);
		const answer = Promise.resolve().then(() => batch(some));
		for (const id of some) asked.set(id, answer);
	}
	await Promise.all(new Set(ids.map((id) => asked.get(id))));
}
/** Whether there is nothing left to find out about them. */
export const counted = (books: readonly Counted[]): boolean => books.every(({ bookId, pageCount }) => pageCount || !normalizeOlid(bookId)?.endsWith('W') || known.has(normalizeOlid(bookId)!));
