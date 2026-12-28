import type { Dye } from '$lib/dye';
import type { Lit, Mood } from '$lib/light';
import { RAMPS, moodOf, type Ramp } from '$lib/ramps';
import { prefs } from './prefs.svelte';

/** The light a reader chose for all of the app. */
class Tint {
	/** Null while every page has its own. */
	readonly ramp = $derived<Ramp | null>(prefs.light === 'mine' ? prefs.ramp : (RAMPS.find(({ id }) => id === prefs.light)?.ramp ?? null));
	readonly mood = $derived<Mood | null>(this.ramp && moodOf(this.ramp));

	/** The same as the colours of a sheet of paper. */
	readonly dye = $derived<Dye | null>(this.mood && [this.mood[1], this.mood[0], this.mood[3], this.mood[2], this.mood[4]]);

	/** What becomes of the light that something would have by itself. */
	over(lit: Lit): Lit {
		return !this.mood || (prefs.keepOwn && lit.own) ? lit : { mood: this.mood, strength: lit.strength, chosen: true };
	}
}

export const tint = new Tint();
