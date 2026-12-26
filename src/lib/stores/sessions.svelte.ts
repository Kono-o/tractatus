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

	async load(owner: string | null): Promise<void> {
		if (owner !== this.#owner) [this.#owner, this.all] = [owner, null];
		this.error = '';
		if (!owner) return;
		try {
			const all = await mySessions();
			if (owner === this.#owner) this.all = all;
		} catch (e) {
			if (owner === this.#owner) this.error = errorMessage(e);
		}
	}

	async end({ id }: Session): Promise<void> {
		const result = await endSession(id);
		if (!result.ok) throw new Error(result.message);
		this.all = this.all?.filter((one) => one.id !== id) ?? null;
	}
}

export const sessions = new Sessions();
