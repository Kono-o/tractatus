import { json } from '@sveltejs/kit';
import { bookSort, openLibrarySearch } from '$lib/api/books';
import { bookProxy } from '$lib/server/books';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url, fetch, setHeaders }) =>
	bookProxy(async () => {
		const page = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '', 10) || 1));
		const results = await openLibrarySearch(fetch, url.searchParams.get('q') ?? '', page, bookSort(url.searchParams.get('sort')));
		setHeaders({ 'cache-control': 'public, max-age=300, s-maxage=86400, stale-while-revalidate=604800' });
		return json(results);
	});
