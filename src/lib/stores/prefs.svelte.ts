import { browser } from '$app/environment';
import { OWN, iconsFrom, type Icons } from '$lib/icons';
import { isLight, rampFrom, type LightId, type Ramp } from '$lib/ramps';

/** What a reader has set for this device. Theme and drafts keep keys of their own, which are older. */
interface Prefs {
	/** How much the colours in the background move. */
	motion: 'lively' | 'calm' | 'still';
	/** Short taps from the phone. */
	buzz: boolean;
	/** Where the app opens. */
	start: '/' | '/books' | '/diary';
	/** The picture on the home screen, in the dark theme and in the light one. */
	icons: Icons;
	/** They have been to where it is put together. */
	picked: boolean;
	/** Which is dressed for Christmas and the like. */
	holidays: boolean;
	/** The light behind the pages: each its `own`, one of RAMPS for all of them, or the reader's, `mine`. */
	light: LightId;
	/** Theirs, which is kept while another is on. */
	ramp: Ramp | null;
	/** Books and people have the colours of their cover or picture all the same. */
	keepOwn: boolean;
	/** Size of the words in an essay, one of SIZES. */
	reading: string;
	/** Reviews that give something away are shown without asking. */
	spoilers: boolean;
}

export const SIZES = ['0.9', '1', '1.12', '1.25', '1.4'];

const KEY = 'tractatus:prefs';
/** Where the size was kept before there were settings. */
const OLD_SIZE = 'tractatus:text';
const DEFAULTS: Prefs = { motion: 'lively', buzz: true, start: '/', icons: OWN, picked: false, holidays: true, light: 'own', ramp: null, keepOwn: false, reading: '1', spoilers: false };

function read(): Prefs {
	if (!browser) return DEFAULTS;
	try {
		const { icon, icons, light: lit, ramp: theirs, ...rest } = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		// Indigo was there for one release.
		const light = lit === 'indigo' ? 'cobalt' : lit;
		const kept: Omit<Prefs, 'icons' | 'light' | 'ramp'> = { ...DEFAULTS, reading: localStorage.getItem(OLD_SIZE) ?? '1', ...rest };
		const ramp = rampFrom(theirs);
		return { ...kept, ramp, light: isLight(light) && (light !== 'mine' || ramp) ? light : 'own', reading: SIZES.includes(kept.reading) ? kept.reading : '1', icons: iconsFrom({ icon, icons, picked: kept.picked }) };
	} catch {
		return DEFAULTS;
	}
}

class Store {
	#all = $state(read());
	get motion() { return this.#all.motion; }
	get buzz() { return this.#all.buzz; }
	get start() { return this.#all.start; }
	get icons() { return this.#all.icons; }
	get holidays() { return this.#all.holidays; }
	get light() { return this.#all.light; }
	get ramp() { return this.#all.ramp; }
	get keepOwn() { return this.#all.keepOwn; }
	get reading() { return this.#all.reading; }
	get spoilers() { return this.#all.spoilers; }

	set(change: Partial<Prefs>): void {
		Object.assign(this.#all, change, change.icons && { picked: true });
		try {
			localStorage.setItem(KEY, JSON.stringify(this.#all));
		} catch {
			/* it holds until the app is closed */
		}
	}
}

export const prefs = new Store();
