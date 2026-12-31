import type { Page } from '$lib/api/schema';

/** Pages can overlap when something moves while the list is open. Keep the first copy and
 * stop loading automatically if a server sends the same cursor or an empty page. */
export function appendPage<T extends { id: string }>(current: Page<T>, next: Page<T>): Page<T> {
	const seen = new Set(current.items.map((item) => item.id));
	const added = next.items.filter(({ id }) => !seen.has(id) && seen.add(id));
	const more = next.hasMore && !!next.nextCursor && next.nextCursor !== current.nextCursor && next.items.length > 0;
	return { items: [...current.items, ...added], hasMore: more, nextCursor: more ? next.nextCursor : null };
}
