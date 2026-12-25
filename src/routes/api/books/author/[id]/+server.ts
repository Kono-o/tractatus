import { json } from '@sveltejs/kit';
import { BookError, bookSort, normalizeAuthorId, openLibraryAuthor } from '$lib/api/books';
import { bookProxy } from '$lib/server/books';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, url, fetch, setHeaders }) =>
	bookProxy(async () => {
		const id = normalizeAuthorId(params.id);
		if (!id) throw new BookError('notFound', 'There is no such author in the catalogue.');
		const page = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '', 10) || 1));
		const author = await openLibraryAuthor(fetch, id, page, bookSort(url.searchParams.get('sort')) || 'popular');
		setHeaders({ 'cache-control': 'public, max-age=300, s-maxage=86400, stale-while-revalidate=604800' });
		return json(author);
	});
