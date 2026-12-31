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
	#flying = new Set<Promise<void>>();
	#owner: string | null = null;
	#asking: Promise<void> | null = null;
	/** How often something changed here. A list that was asked for before that does not know of it. */
	#writes = 0;

	has(bookId: string): boolean {
		return this.#keys.has(normalizeOlid(bookId));
	}

	/** Follows the account: a different reader, or none, never sees the previous one's books. */
	async load(owner: string | null, force = false): Promise<void> {
		if (owner !== this.#owner) {
			this.#owner = owner;
			this.#busy = new Set();
			this.#flying = new Set();
			this.#asking = null;
			this.items = [];
			this.status = 'idle';
		}
		if (!owner) return;
		if (this.#asking) {
			if (force) this.#writes++;
			return this.#asking;
		}
		if (this.status === 'ready' && !force) return;
		const task = this.#load(this.#flying).finally(() => {
			if (this.#asking === task) this.#asking = null;
		});
		this.#asking = task;
		return task;
	}

	async #load(flying: Set<Promise<void>>): Promise<void> {
		if (this.status !== 'ready') this.status = 'loading';
		try {
			for (let writes = -1; writes !== this.#writes; ) {
				writes = this.#writes;
				const items = await myShelf();
				if (this.#flying !== flying) return;
				// A write in flight knows better than an answer that left before it.
				await Promise.all(flying);
				if (this.#flying !== flying) return;
				if (writes === this.#writes) this.items = items;
			}
			this.status = 'ready';
		} catch {
			if (this.#flying === flying && this.status !== 'ready') this.status = 'failed';
		}
	}

	async toggle(book: ShelfWrite): Promise<void> {
		await (this.has(book.bookId) ? this.remove(book.bookId) : this.add(book));
	}

	async add(book: ShelfWrite): Promise<void> {
		const key = normalizeOlid(book.bookId);
		if (!key || this.#busy.has(key) || this.has(key)) return;
		const placeholder: ShelfItem = { ...book, id: `pending-${key}`, bookId: key, addedAt: new Date().toISOString() };
		await this.#write(key, [placeholder, ...this.items], async (mine) => {
			const result = await addToShelf({ ...book, bookId: key });
			if (!result.ok) throw new Error(result.message);
			if (!mine()) return;
			this.items = this.items.map((i) => (i.id === placeholder.id ? result : i));
			light.swell();
		});
	}

	async remove(bookId: string): Promise<void> {
		const key = normalizeOlid(bookId);
		const item = this.items.find((i) => normalizeOlid(i.bookId) === key);
		if (!key || !item || this.#busy.has(key)) return;
		await this.#write(key, this.items.filter((i) => i !== item), async (mine) => {
			const result = await removeFromShelf(key);
			if (!result.ok) throw new Error(result.message);
			if (!mine()) return;
			toasts.show('Removed from your shelf', { mark: 'gone', action: { label: 'Undo', run: () => void (mine() && this.add(item)) } });
		});
	}

	/** Logging a book takes it off the shelf on the server; this catches up. */
	took(bookId: string): void {
		const key = normalizeOlid(bookId);
		this.#writes++;
		this.items = this.items.filter((i) => normalizeOlid(i.bookId) !== key);
	}

	#write(key: string, optimistic: ShelfItem[], commit: (mine: () => boolean) => Promise<void>): Promise<void> {
		const flying = this.#flying;
		const writing = this.#commit(key, optimistic, commit).finally(() => flying.delete(writing));
		flying.add(writing);
		return writing;
	}
	async #commit(key: string, optimistic: ShelfItem[], commit: (mine: () => boolean) => Promise<void>): Promise<void> {
		const [before, busy] = [this.items, this.#busy];
		// Somebody else may be here by the time there is an answer.
		const mine = () => this.#busy === busy;
		this.#writes++;
		this.items = optimistic;
		busy.add(key);
		try {
			await commit(mine);
		} catch (error) {
			if (!mine()) return;
			// Undo only this book: another write may have landed meanwhile.
			const old = before.find((i) => normalizeOlid(i.bookId) === key);
			const rest = this.items.filter((i) => normalizeOlid(i.bookId) !== key);
			this.items = old ? [old, ...rest].sort((a, b) => b.addedAt.localeCompare(a.addedAt)) : rest;
			toasts.error(errorMessage(error));
		} finally {
			if (mine()) this.#writes++;
			busy.delete(key);
		}
	}
}

export const shelf = new Shelf();
