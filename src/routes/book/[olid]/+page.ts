import { error, redirect } from '@sveltejs/kit';
import { BookError, coverUrl, getBook, normalizeOlid, resizeCover, usualCover, type BookDetails } from '$lib/api/books';
import { getBookPage, getBookStats } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cachePublicly, required } from '$lib/load';
import { view } from '$lib/view.svelte';
import type { PageLoadEvent } from './$types';

export const load = view(async (event: PageLoadEvent) => {
	const olid = normalizeOlid(event.params.olid);
	if (!olid) error(404, 'There is nothing at this address.');

	const call = publicRpc(event.fetch);
	const [details, community, stats] = await Promise.all([
		getBook(event.fetch, olid).catch((e: unknown) => (e instanceof BookError ? e : new BookError('unavailable', ''))),
		required(getBookPage(call, olid), ''),
		getBookStats(call, olid).catch(() => null)
	]);

	// An edition's page is its work's page, and the address says so.
	const canonical = details instanceof BookError ? olid : details.olid;
	if (canonical !== event.params.olid) redirect(308, `/book/${canonical}`);

	const [review] = community.reviews;
	if (details instanceof BookError) {
		// The catalogue is a third party. When it is down, what readers recorded is enough for a page.
		if (!review) error(details.kind === 'notFound' ? 404 : 503, details.message);
		const book: BookDetails & { cover: string | null } = {
			olid, title: review.title, author: review.bookAuthor, coverI: null, year: null, editions: null,
			subjects: [], pages: null, description: null, cover: resizeCover(review.coverUrl, 'L')
		};
		return { book, community, stats };
	}
	cachePublicly(event);
	const coverI = usualCover(community.reviews) ?? details.coverI;
	return { book: { ...details, coverI, cover: coverUrl(coverI, 'L') ?? resizeCover(review?.coverUrl, 'L') }, community, stats };
});
