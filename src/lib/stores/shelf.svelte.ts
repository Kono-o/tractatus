import { addToShelf, removeFromShelf, type ShelfWrite } from '$lib/api/mutations';
import { myShelf } from '$lib/api/queries';
import { normalizeOlid } from '$lib/api/books';
import { errorMessage } from '$lib/api/errors';
import type { ShelfItem } from '$lib/api/schema';
import { light } from './light.svelte';
import { toasts } from './toasts.svelte';

/**
 * Books the signed-in reader means to read. Several pages ask "is this on my shelf?", so it is
 * loaded once. Writes show immediately and are undone if the database refuses them.
 */
class Shelf {
	items = $state.raw<ShelfItem[]>([]);
	status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
	#keys = $derived(new Set(this.items.map((i) => normalizeOlid(i.bookId))));
	#busy = new Set<string>();
	#owner: string | null = null;

	has(bookId: string): boolean {
		return this.#keys.has(normalizeOlid(bookId));
	}

	/** Follows the account: a different reader, or none, never sees the previous one's books. */
	async load(owner: string | null, force = false): Promise<void> {
		if (owner !== this.#owner) {
			this.#owner = owner;
			this.items = [];
			this.status = 'idle';
		}
		if (!owner || this.status === 'loading' || (this.status === 'ready' && !force)) return;
		if (this.status !== 'ready') this.status = 'loading';
		try {
			const items = await myShelf();
			// A write in flight knows better than an answer that left before it.
			if (this.#owner !== owner || (this.status === 'ready' && this.#busy.size)) return;
			this.items = items;
			this.status = 'ready';
		} catch {
			if (this.#owner === owner && this.status !== 'ready') this.status = 'failed';
		}
	}

	async toggle(book: ShelfWrite): Promise<void> {
		await (this.has(book.bookId) ? this.remove(book.bookId) : this.add(book));
	}

	async add(book: ShelfWrite): Promise<void> {
		const key = normalizeOlid(book.bookId);
		if (!key || this.#busy.has(key) || this.has(key)) return;
		const placeholder: ShelfItem = { ...book, id: `pending-${key}`, bookId: key, addedAt: new Date().toISOString() };
		await this.#write(key, [placeholder, ...this.items], async () => {
			const result = await addToShelf({ ...book, bookId: key });
			if (!result.ok) throw new Error(result.message);
			this.items = this.items.map((i) => (i.id === placeholder.id ? result : i));
			light.swell();
		});
	}

	async remove(bookId: string): Promise<void> {
		const key = normalizeOlid(bookId);
		const item = this.items.find((i) => normalizeOlid(i.bookId) === key);
		if (!key || !item || this.#busy.has(key)) return;
		await this.#write(key, this.items.filter((i) => i !== item), async () => {
			const result = await removeFromShelf(key);
			if (!result.ok) throw new Error(result.message);
			toasts.show('Removed from your shelf', { mark: 'gone', action: { label: 'Undo', run: () => void this.add(item) } });
		});
	}

	/** Logging a book takes it off the shelf on the server; this catches up. */
	took(bookId: string): void {
		const key = normalizeOlid(bookId);
		this.items = this.items.filter((i) => normalizeOlid(i.bookId) !== key);
	}

	async #write(key: string, optimistic: ShelfItem[], commit: () => Promise<void>): Promise<void> {
		const before = this.items;
		this.items = optimistic;
		this.#busy.add(key);
		try {
			await commit();
		} catch (error) {
			// Undo only this book: another write may have landed meanwhile.
			const old = before.find((i) => normalizeOlid(i.bookId) === key);
			const rest = this.items.filter((i) => normalizeOlid(i.bookId) !== key);
			this.items = old ? [old, ...rest].sort((a, b) => b.addedAt.localeCompare(a.addedAt)) : rest;
			toasts.error(errorMessage(error));
		} finally {
			this.#busy.delete(key);
		}
	}
}

export const shelf = new Shelf();
