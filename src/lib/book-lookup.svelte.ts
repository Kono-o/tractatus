import { coverUrl, searchBooks, type BookSummary } from '$lib/api/books';
import { errorMessage } from '$lib/api/errors';
import type { Favorite } from '$lib/api/schema';
import { took } from '$lib/pace';

type Found = { items: BookSummary[]; near: boolean };
/** Deleting a letter should not ask the catalogue again. */
const known = new Map<string, Found>();

/** Books as you type. Call during component setup and bind an input to `query`. */
export function bookLookup(limit = 12) {
	let query = $state('');
	let found = $state.raw<Found & { for: string }>({ items: [], near: false, for: '' });
	let error = $state('');
	let busy = $state(false);
	/** When the catalogue was asked, for whoever counts the seconds. */
	let began = $state(0);
	const wanted = $derived(query.trim().toLowerCase().replace(/\s+/g, ' '));

	$effect(() => {
		const text = wanted;
		error = '';
		if (text.length < 2) {
			busy = false;
			found = { items: [], near: false, for: '' };
			return;
		}
		const before = known.get(text);
		if (before) {
			busy = false;
			found = { ...before, for: text };
			return;
		}
		let current = true;
		busy = true;
		began = performance.now();
		const timer = setTimeout(async () => {
			const asked = performance.now();
			try {
				const { items, near = false } = await searchBooks(fetch, text);
				if (!current) return;
				took('search', performance.now() - asked);
				known.set(text, { items, near });
				if (known.size > 60) known.delete(known.keys().next().value!);
				found = { items, near, for: text };
			} catch (e) {
				if (current) error = errorMessage(e);
			} finally {
				if (current) busy = false;
			}
		}, 280);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});

	return {
		get query() {
			return query;
		},
		set query(value: string) {
			query = value;
		},
		get items() {
			return found.for === wanted ? found.items.slice(0, limit) : [];
		},
		get near() {
			return found.for === wanted && found.near;
		},
		/** True once there is an answer to what is in the box, and it is "nothing". */
		get none() {
			return !busy && !error && wanted.length > 1 && found.for === wanted && !found.items.length;
		},
		get busy() {
			return busy;
		},
		get began() {
			return began;
		},
		get error() {
			return error;
		}
	};
}

/** What the diary, lists and favourites store about a book. */
export const asBook = (b: BookSummary): Favorite => ({ bookId: b.olid, title: b.title, bookAuthor: b.author, coverUrl: coverUrl(b.coverI, 'M') });
