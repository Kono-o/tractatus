import { errorMessage } from '$lib/api/errors';
import { endSession } from '$lib/api/mutations';
import { mySessions } from '$lib/api/queries';
import type { Session } from '$lib/api/schema';

/** Where the reader is signed in. Asked for by whatever shows it. */
class Sessions {
	/** Null until it is known. */
	all = $state.raw<Session[] | null>(null);
	error = $state('');
	readonly others = $derived(this.all?.filter((one) => !one.current) ?? null);
	#owner: string | null = null;

	#request = 0;

	reset(): void {
		this.#request++;
		this.#owner = null;
		this.all = null;
		this.error = '';
	}

	async load(owner: string | null): Promise<void> {
		const request = ++this.#request;
		if (owner !== this.#owner) [this.#owner, this.all] = [owner, null];
		this.error = '';
		if (!owner) return;
		try {
			const all = await mySessions();
			if (request === this.#request) this.all = all;
		} catch (e) {
			if (request === this.#request) this.error = errorMessage(e);
		}
	}

	async end({ id }: Session): Promise<void> {
		const owner = this.#owner;
		const result = await endSession(id);
		if (owner !== this.#owner) return;
		if (!result.ok) throw new Error(result.message);
		this.#request++;
		this.all = this.all?.filter((one) => one.id !== id) ?? null;
	}
}

export const sessions = new Sessions();
