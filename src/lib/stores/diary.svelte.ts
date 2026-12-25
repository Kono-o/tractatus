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
	/** Something was written while the list was on its way. */
	#overtaken = false;

	readonly reading = $derived(this.items.filter((l) => !l.endDate));

	of(bookId: string): OwnLog | null {
		return this.#byBook.get(normalizeOlid(bookId)) ?? null;
	}

	follow(owner: string | null): void {
		if (owner === this.#owner) return;
		this.#owner = owner;
		this.items = [];
		this.status = 'idle';
	}

	/** Call from an effect: it runs again when somebody signs in, and not because of the answer. */
	need(owner: string | null, force = false): void {
		untrack(() => void this.#load(owner, force));
	}

	async #load(owner: string | null, force: boolean): Promise<void> {
		this.follow(owner);
		if (!owner || this.status === 'loading' || (this.status === 'ready' && !force)) return;
		this.#overtaken = false;
		this.status = this.status === 'ready' ? 'ready' : 'loading';
		try {
			const items = await myLogs();
			if (this.#owner !== owner) return;
			this.items = items;
			this.status = 'ready';
			if (this.#overtaken) void this.#load(owner, true);
		} catch (e) {
			if (this.#owner !== owner) return;
			this.error = errorMessage(e);
			this.status = 'failed';
		}
	}

	put(log: OwnLog): void {
		if (this.status === 'loading') this.#overtaken = true;
		this.items = [log, ...this.items.filter((l) => l.id !== log.id)];
	}
	drop(id: string): void {
		if (this.status === 'loading') this.#overtaken = true;
		this.items = this.items.filter((l) => l.id !== id);
	}
}

export const diary = new Diary();
