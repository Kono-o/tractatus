import { onMount } from 'svelte';
import type { Page } from '$lib/api/schema';
import { fromTheTop, type View } from '$lib/view.svelte';

interface Below<T> {
	/** The first page as it was when the rest was read, since a newer one may have pushed some of it down. */
	first: T[];
	items: T[];
	cursor: string | null;
	more: boolean;
}

/** As many as the first screen has room for. */
const FIRST = 4;
/** After the page has come in. */
const SETTLED = 420;

/**
 * How much of a list is made. What a page needs to come in with is little, and the rest is added a few
 * at a time while nothing else is going on. A page that was left further down is there in full.
 */
function growing(length: () => number) {
	let made = $state(fromTheTop() ? FIRST : Infinity);
	onMount(() => {
		if (made === Infinity) return;
		const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 40));
		const drop = window.cancelIdleCallback ?? clearTimeout;
		let next = 0;
		const grow = () => {
			made = made + 3 < length() ? made + 3 : Infinity;
			if (made < Infinity) next = idle(grow, { timeout: 250 });
		};
		const settled = setTimeout(grow, SETTLED);
		return () => {
			clearTimeout(settled);
			drop(next);
		};
	});
	return () => made;
}

/** The first page of a feed, plus whatever has been scrolled in since. That is kept with the page, so Back returns to the same depth. */
export function pager<V, T extends { id: string }>(view: () => View<V>, name: keyof V & string, next: (cursor: string) => Promise<Page<T>>) {
	const first = $derived(view().value[name] as Page<T>);
	const below = $derived(view().below[name] as Below<T> | undefined);
	const items = $derived.by(() => {
		if (!below) return first.items;
		const seen = new Set<string>();
		return [...first.items, ...below.first, ...below.items].filter(({ id }) => !seen.has(id) && seen.add(id));
	});
	const made = growing(() => items.length);

	return {
		get items() {
			return made() < items.length ? items.slice(0, made()) : items;
		},
		get more() {
			return made() === Infinity && (below ? below.more : first.hasMore && !!first.nextCursor);
		},
		async load() {
			const [of, had] = [view(), below];
			const cursor = had ? had.cursor : first.nextCursor;
			if (!cursor) return;
			const top = had?.first ?? first.items;
			const page = await next(cursor);
			if (of.below[name] !== had) return;
			of.below = { ...of.below, [name]: { first: top, items: [...(had?.items ?? []), ...page.items], cursor: page.nextCursor, more: page.hasMore && !!page.nextCursor && page.nextCursor !== cursor && page.items.length > 0 } satisfies Below<T> };
		}
	};
}
