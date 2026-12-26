import { error, redirect } from '@sveltejs/kit';
import { BookError, bookSort, getAuthor, normalizeAuthorId } from '$lib/api/books';
import { cachePublicly } from '$lib/load';
import { view } from '$lib/view.svelte';
import type { PageLoadEvent } from './$types';

export const load = view(async (event: PageLoadEvent) => {
	const id = normalizeAuthorId(event.params.id);
	if (!id) error(404, 'There is nothing at this address.');
	if (id !== event.params.id) redirect(308, `/author/${id}`);
	const sort = bookSort(event.url.searchParams.get('sort')) || 'popular';
	try {
		const author = await getAuthor(event.fetch, id, 1, sort);
		cachePublicly(event, 3600);
		return { author, sort };
	} catch (e) {
		if (e instanceof BookError) error(e.kind === 'notFound' ? 404 : 503, e.message);
		throw e;
	}
});
