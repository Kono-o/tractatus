import type { Page } from '$lib/api/schema';

/** A server-rendered first page plus whatever has been scrolled in since. */
export function pager<T extends { id: string }>(first: () => Page<T>, next: (cursor: string) => Promise<Page<T>>) {
	let extra = $state.raw<{ of: Page<T>; items: T[]; cursor: string | null; more: boolean } | null>(null);
	const live = $derived(extra && extra.of === first() ? extra : null);
	const items = $derived(live ? [...first().items, ...live.items] : first().items);
	const more = $derived(live ? live.more : first().hasMore);

	return {
		get items() {
			return items;
		},
		get more() {
			return more;
		},
		async load() {
			const of = first();
			const cursor = live ? live.cursor : of.nextCursor;
			if (!cursor) return;
			const page = await next(cursor);
			if (first() !== of) return;
			extra = { of, items: [...(live?.items ?? []), ...page.items], cursor: page.nextCursor, more: page.hasMore && page.items.length > 0 };
		},
		/** For SvelteKit snapshots, so Back returns to the same depth. */
		snapshot: {
			capture: () => (live ? { items: live.items, cursor: live.cursor, more: live.more } : null),
			restore: (saved: { items: T[]; cursor: string | null; more: boolean } | null) => {
				if (saved) extra = { of: first(), ...saved };
			}
		}
	};
}
