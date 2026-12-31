import { untrack } from 'svelte';
import { myLogs } from '$lib/api/queries';
import { normalizeOlid } from '$lib/api/books';
import { errorMessage } from '$lib/api/errors';
import type { OwnLog } from '$lib/api/schema';

/**
 * Everything the signed-in reader has logged, so any page can say "you gave this four stars".
 * Loaded when something first asks, and kept current by the sheet that writes to it.
 */
class Diary {
	items = $state.raw<OwnLog[]>([]);
	status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
	error = $state('');
	#byBook = $derived(new Map(this.items.map((l) => [normalizeOlid(l.bookId), l])));
	#owner: string | null = null;
	/** How often something was written here. A list that was asked for before that does not know of it. */
	#writes = 0;
	#asking: Promise<void> | null = null;

	readonly reading = $derived(this.items.filter((l) => !l.endDate));

	of(bookId: string): OwnLog | null {
		return this.#byBook.get(normalizeOlid(bookId)) ?? null;
	}

	follow(owner: string | null): void {
		if (owner === this.#owner) return;
		this.#owner = owner;
		this.error = '';
		this.#writes++;
		this.#asking = null;
		this.items = [];
		this.status = 'idle';
	}

	/** Call from an effect: it runs again when somebody signs in, and not because of the answer. */
	need(owner: string | null, force = false): Promise<void> {
		return untrack(() => {
			this.follow(owner);
			if (!owner) return Promise.resolve();
			if (this.#asking) {
				// An import or reconnect may have changed the server during the current read.
				if (force) this.#writes++;
				return this.#asking;
			}
			if (this.status === 'ready' && !force) return Promise.resolve();
			const task = this.#load(owner).finally(() => {
				if (this.#asking === task) this.#asking = null;
			});
			this.#asking = task;
			return task;
		});
	}

	async #load(owner: string): Promise<void> {
		if (this.status !== 'ready') this.status = 'loading';
		try {
			for (let writes = -1; writes !== this.#writes; ) {
				writes = this.#writes;
				const items = await myLogs();
				if (this.#owner !== owner) return;
				if (writes === this.#writes) this.items = items;
			}
			this.error = '';
			this.status = 'ready';
		} catch (e) {
			// What is here already is better than nothing.
			if (this.#owner !== owner || this.status === 'ready') return;
			this.error = errorMessage(e);
			this.status = 'failed';
		}
	}

	put(log: OwnLog): void {
		this.#writes++;
		this.items = [log, ...this.items.filter((l) => l.id !== log.id && l.bookId !== log.bookId)];
	}
	drop(id: string): void {
		this.#writes++;
		this.items = this.items.filter((l) => l.id !== id);
	}
}

export const diary = new Diary();
