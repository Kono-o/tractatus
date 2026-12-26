import type { Attachment } from 'svelte/attachments';

/** Lets the light behind the page answer to what happens on it. */
class Light {
	/** Goes up each time something was finished: a book logged, an essay published, a goal set. */
	swells = $state(0);
	/** What it is made of at the moment, from the dark end to the bright one. */
	colours = $state.raw<readonly string[]>([]);
	swell(): void {
		this.swells++;
	}
}

export const light = new Light();

/**
 * Gives the colours of the light to what glows with them, as `--lit-1` to `--lit-4`. Not to the page as
 * a whole, every part of which would have to be styled again each time they change.
 */
export const bathed: Attachment<HTMLElement> = (node) => light.colours.forEach((colour, i) => node.style.setProperty(`--lit-${i + 1}`, colour));
