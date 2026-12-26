import type { Attachment } from 'svelte/attachments';
import { card, inSight } from '$lib/cards';
import { stamp } from '$lib/format';
import { siteOrigin } from '$lib/site';
import { dialogs } from '$lib/stores/dialogs.svelte';

export interface Shared {
	url: string;
	title: string;
	/** The page as a square picture. */
	card: string;
}
/** A page, what it is called, and whatever its picture shows that can change: pictures are kept by address, so a changed one needs another. */
export type Sharing = [path: string, title: string, ...state: unknown[]];

const cardOf = ([path, title, ...state]: Sharing): string =>
	// Every public page has its card at the same path under /api/og.
	`${siteOrigin()}/api/og${path}?shape=square&v=${stamp(title, ...state)}`;

/** Opens the panel for sending a page to somebody. */
export function share(...of: Sharing): void {
	const [path, title] = of;
	dialogs.share = { url: new URL(path, siteOrigin()).href, title, card: cardOf(of) };
}

/** On a button that will call `share` with the same: its picture is fetched ahead. */
export const readyToShare = (of: () => Sharing): Attachment<HTMLElement> => inSight(() => cardOf(of()));
/** For something new that has just been offered to be sent on. */
export const drawAhead = (...of: Sharing): void => void card(cardOf(of)).catch(() => {});
