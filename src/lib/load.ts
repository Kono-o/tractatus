import { error, redirect, type LoadEvent } from '@sveltejs/kit';
import { browser } from '$app/environment';
import { ApiError } from '$lib/api/errors';
import { normalizeUsername, usernameProblem } from '$lib/api/credentials';

/** Turns a failed read into a real HTTP error, so "the database is down" is never shown as "not found". */
export async function required<T>(read: Promise<T>, missing: string): Promise<NonNullable<T>> {
	let value: T;
	try {
		value = await read;
	} catch (e) {
		if (e instanceof ApiError) error(503, e.message);
		throw e;
	}
	if (value === null || value === undefined) error(404, missing);
	return value;
}

/** Pages rendered on the server are the same for everyone, so the edge may keep them briefly. */
export function cachePublicly(event: Pick<LoadEvent, 'setHeaders'>, seconds = 30): void {
	if (!browser) event.setHeaders({ 'cache-control': `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=60` });
}

/**
 * A page has one address. Whoever came by an earlier name of its author, an earlier address or one with
 * capitals in it is taken there. Not for good (308), because a name can be taken back.
 */
export function settle(event: Pick<LoadEvent, 'params' | 'url'>, username: string, path: string, slug = event.params.slug): void {
	if (normalizeUsername(event.params.username ?? '') !== username || slug !== event.params.slug) redirect(307, path + event.url.search);
}

/** `/@Ada` and the older `/ada` both settle on `/@ada`. */
export function usernameParam(event: Pick<LoadEvent, 'params' | 'url'>): string {
	const raw = event.params.username ?? '';
	const name = normalizeUsername(raw);
	if (usernameProblem(name)) error(404, 'There is nothing at this address.');
	if (raw !== `@${name}`) {
		const rest = event.url.pathname.split('/').slice(2).join('/');
		redirect(308, `/@${name}${rest ? `/${rest}` : ''}${event.url.search}`);
	}
	return name;
}
