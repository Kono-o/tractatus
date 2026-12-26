import { stamp } from '$lib/format';
import { siteOrigin } from '$lib/site';
import { dialogs } from '$lib/stores/dialogs.svelte';

export interface Shared {
	url: string;
	title: string;
	/** The page as a square picture. */
	card: string;
}

/**
 * Opens the panel for sending a page to somebody. `state` is whatever its picture shows that can
 * change: pictures are kept by address, so a changed one needs another.
 */
export function share(path: string, title: string, ...state: unknown[]): void {
	const origin = siteOrigin();
	dialogs.share = {
		url: new URL(path, origin).href,
		title,
		// Every public page has its card at the same path under /api/og.
		card: `${origin}/api/og${path}?shape=square&v=${stamp(title, ...state)}`
	};
}
