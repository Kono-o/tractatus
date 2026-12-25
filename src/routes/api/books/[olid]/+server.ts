import { error, json } from '@sveltejs/kit';
import { normalizeOlid, openLibraryBook } from '$lib/api/books';
import { bookProxy } from '$lib/server/books';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, fetch, setHeaders }) =>
	bookProxy(async () => {
		const olid = normalizeOlid(params.olid);
		if (!olid) error(404, 'That is not a book id.');
		const book = await openLibraryBook(fetch, olid);
		setHeaders({ 'cache-control': 'public, max-age=300, s-maxage=604800, stale-while-revalidate=2592000' });
		return json(book);
	});
