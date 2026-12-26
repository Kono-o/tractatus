import { BookError, bookSort, searchBooks } from '$lib/api/books';
import { ApiError } from '$lib/api/errors';
import { searchEssays, searchLogs, searchReaders } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cachePublicly } from '$lib/load';
import { view } from '$lib/view.svelte';
import type { PageLoadEvent } from './$types';

const SCOPES = ['books', 'essays', 'reviews', 'readers'] as const;

export const load = view(async (event: PageLoadEvent) => {
	const query = (event.url.searchParams.get('q') ?? '').trim().slice(0, 200);
	const asked = event.url.searchParams.get('in');
	const scope = SCOPES.find((s) => s === asked) ?? 'books';
	const sort = bookSort(event.url.searchParams.get('sort'));
	const call = publicRpc(event.fetch);

	const run = async () => {
		if (!query) return null;
		if (scope === 'books') return { scope, ...(await searchBooks(event.fetch, query, 1, sort)) };
		if (scope === 'essays') return { scope, items: await searchEssays(call, query, 40) };
		if (scope === 'reviews') return { scope, items: await searchLogs(call, query, 40) };
		return { scope, items: await searchReaders(call, query, 40) };
	};
	try {
		const results = await run();
		cachePublicly(event, 60);
		return { query, scope, sort, results, problem: '' };
	} catch (e) {
		// A failed search keeps its box and tabs, so the reader can try another.
		if (e instanceof BookError || e instanceof ApiError) return { query, scope, sort, results: null, problem: e.message };
		throw e;
	}
});
