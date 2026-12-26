import { browser } from '$app/environment';
import { isIcon, type IconId } from '$lib/icons';

/** What a reader has set for this device. Theme and drafts keep keys of their own, which are older. */
interface Prefs {
	/** How much the colours in the background move. */
	motion: 'lively' | 'calm' | 'still';
	/** Short taps from the phone. */
	buzz: boolean;
	/** Where the app opens. */
	start: '/' | '/books' | '/diary';
	/** The picture on the home screen. `match` is Dusk by night and Dawn by day. */
	icon: IconId | 'match';
	/** Size of the words in an essay, one of SIZES. */
	reading: string;
	/** Reviews that give something away are shown without asking. */
	spoilers: boolean;
}

export const SIZES = ['0.9', '1', '1.12', '1.25', '1.4'];

const KEY = 'tractatus:prefs';
/** Where the size was kept before there were settings. */
const OLD_SIZE = 'tractatus:text';
const DEFAULTS: Prefs = { motion: 'lively', buzz: true, start: '/', icon: 'dark', reading: '1', spoilers: false };

function read(): Prefs {
	if (!browser) return DEFAULTS;
	try {
		const kept: Prefs = { ...DEFAULTS, reading: localStorage.getItem(OLD_SIZE) ?? '1', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
		return { ...kept, reading: SIZES.includes(kept.reading) ? kept.reading : '1', icon: kept.icon === 'match' || isIcon(kept.icon) ? kept.icon : 'dark' };
	} catch {
		return DEFAULTS;
	}
}

class Store {
	#all = $state(read());
	get motion() { return this.#all.motion; }
	get buzz() { return this.#all.buzz; }
	get start() { return this.#all.start; }
	get icon() { return this.#all.icon; }
	get reading() { return this.#all.reading; }
	get spoilers() { return this.#all.spoilers; }

	set(change: Partial<Prefs>): void {
		Object.assign(this.#all, change);
		try {
			localStorage.setItem(KEY, JSON.stringify(this.#all));
		} catch {
			/* it holds until the app is closed */
		}
	}
}

export const prefs = new Store();
