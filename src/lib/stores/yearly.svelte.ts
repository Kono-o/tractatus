import { browser } from '$app/environment';
import { yearIsHere } from '$lib/api/queries';
import { season } from '$lib/year';

/** Whether there is a year to look back on just now, and what its reader has done about it on this device. */
const KEYS = { told: 'tractatus-year-told', ready: 'tractatus-year-ready', seen: 'tractatus-year-seen', small: 'tractatus-year-small' };
type Key = keyof typeof KEYS;

class Yearly {
	#generation = 0;
	/** Null but for the first week of January. */
	year = $state(season());
	#kept = $state<Record<Key, string | null>>({ told: null, ready: null, seen: null, small: null });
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
	/** Only a pill on the feed: they have watched it, or would rather have it out of the way. */
	get small() { return this.#is('small') || this.seen; }
	watch(): () => void {
		let timer: ReturnType<typeof setTimeout>;
		const check = () => {
			clearTimeout(timer);
			const now = new Date();
			this.year = season(now);
			const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
			timer = setTimeout(check, next.getTime() - now.getTime());
		};
		check();
		document.addEventListener('visibilitychange', check);
		return () => {
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', check);
		};
	}

	/** Leaves a notification that it is here, the first time this device is used in January. Answers whether there is a new one. */
	async tell(): Promise<boolean> {
		const generation = this.#generation;
		const year = this.year;
		if (year === null || this.#is('told')) return false;
		try {
			const result = await yearIsHere(year);
			if (generation !== this.#generation || year !== this.year) return false;
			if (result.ok) this.#mark('told', this.year);
			return result.ok && result.told;
		} catch {
			// Another time will do.
			return false;
		}
	}
	found = () => this.#mark('ready', this.year);
	watched = (year: number) => void (year === this.year && this.#mark('seen', year));
	shrink = () => this.#mark('small', this.year);
	/** Whoever signs in next has a year of their own. */
	forget(): void {
		this.#generation++;
		for (const key of Object.keys(KEYS) as Key[]) {
			this.#kept[key] = null;
			try {
				localStorage.removeItem(KEYS[key]);
			} catch {
				// Nothing was kept.
			}
		}
	}
}
export const yearly = new Yearly();
