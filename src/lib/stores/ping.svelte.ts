import type { News } from '$lib/push';
import { buzz } from '$lib/touch';

const LASTS = 5000;

/** What came in while they are looking at something else in the app: shown at the top for a moment, as a phone would. */
class Ping {
	now = $state.raw<(News & { n: number }) | null>(null);
	#n = 0;
	#timer: ReturnType<typeof setTimeout> | undefined;

	/** `here` is the page they are on. What is on it already needs no telling. */
	show(news: News, here: string): void {
		const path = news.path.split(/[?#]/)[0];
		if (here === path || (news.channel === 'messages' && here === '/messages')) return;
		this.now = { ...news, n: ++this.#n };
		buzz('tick');
		this.release();
	}
	hold(): void {
		clearTimeout(this.#timer);
	}
	release(): void {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.drop(), LASTS);
	}
	/** Gone, or only when it is about that page, because they have gone there by themselves. */
	drop(path?: string): void {
		if (path !== undefined && this.now?.path.split(/[?#]/)[0] !== path) return;
		clearTimeout(this.#timer);
		this.now = null;
	}
}

export const ping = new Ping();
