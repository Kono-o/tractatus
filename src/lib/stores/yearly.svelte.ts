import { browser } from '$app/environment';
import { season } from '$lib/year';

/** Whether there is a year to look back on just now, and what its reader has done about it on this device. */
const KEYS = { ready: 'tractatus-year-ready', seen: 'tractatus-year-seen', away: 'tractatus-year' };
type Key = keyof typeof KEYS;

class Yearly {
	/** Null outside December and January. */
	year = $state(season());
	#kept = $state<Record<Key, string | null>>({ ready: null, seen: null, away: null });
	constructor() {
		if (browser) for (const key of Object.keys(KEYS) as Key[]) this.#kept[key] = this.#read(key);
	}
	#read(key: Key) {
		try {
			return localStorage.getItem(KEYS[key]);
		} catch {
			return null;
		}
	}
	#mark(key: Key, year: number | null) {
		if (this.#kept[key] === String(year)) return;
		this.#kept[key] = String(year);
		try {
			localStorage.setItem(KEYS[key], String(year));
		} catch {
			// Without storage it is only for now.
		}
	}
	#is = (key: Key) => this.year !== null && this.#kept[key] === String(this.year);
	/** There is something in it. */
	get ready() { return this.#is('ready'); }
	get seen() { return this.#is('seen'); }
	/** Sent away from the feed. */
	get away() { return this.#is('away'); }
	found = () => this.#mark('ready', this.year);
	watched = (year: number) => void (year === this.year && this.#mark('seen', year));
	dismiss = () => this.#mark('away', this.year);
	/** Whoever signs in next has a year of their own. */
	forget = () => (Object.keys(KEYS) as Key[]).forEach((key) => {
		this.#kept[key] = null;
		try {
			localStorage.removeItem(KEYS[key]);
		} catch {
			// Nothing was kept.
		}
	});
}
export const yearly = new Yearly();
