import { json } from '@sveltejs/kit';
import { MOST_AT_ONCE, normalizeOlid, openLibraryPages } from '$lib/api/books';
import { bookProxy } from '$lib/server/books';
import type { RequestHandler } from './$types';

/** How many pages each of these has: `?ids=OL1W,OL2W`. */
export const GET: RequestHandler = ({ url, fetch, setHeaders }) =>
	bookProxy(async () => {
		const ids = [...new Set((url.searchParams.get('ids') ?? '').split(',').flatMap((id) => normalizeOlid(id) ?? []))].slice(0, MOST_AT_ONCE);
		const pages = await openLibraryPages(fetch, ids);
		setHeaders({ 'cache-control': 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=2592000' });
		return json(pages);
	});
