import { error } from '@sveltejs/kit';
import { coverUrl, normalizeOlid, openLibraryBook, resizeCover } from '$lib/api/books';
import { getBookPage } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { count } from '$lib/format';
import { box, card, clip, colors, found, heading, momentOf, passage, signature, sizeOf, standing, stars, titleSize, volume, words } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A book, standing in the colours of its own cover. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const olid = normalizeOlid(params.olid) ?? error(404, 'Nothing here.');
	const [book, community] = await Promise.all([openLibraryBook(fetch, olid).catch(() => null), found(getBookPage(publicRpc(fetch), olid))]);
	const [review] = community.reviews;
	const full = book?.title ?? review?.title ?? error(404, 'Nothing here.');
	const title = clip(full, 110);
	const author = book?.author ?? review?.bookAuthor;
	const art = await volume(full, coverUrl(book?.coverI, 'L') ?? resizeCover(review?.coverUrl, 'L'));
	// Only when every review is in hand, or the mean would be of the newest ones.
	const given = community.reviews.length >= community.reviewCount ? community.reviews.flatMap(({ rating }) => rating ?? []) : [];
	const mean = given.length ? given.reduce((sum, n) => sum + n, 0) / given.length : 0;
	return card(
		size,
		{ mood: art.mood, moment: momentOf(olid), solids: [standing(art, 500, 925, 322)] },
		words(size, 620, [
			heading(title, titleSize(title, 112, 620)),
			author ? passage(clip(author, 60), 38, { marginTop: 18 }) : null,
			mean
				? box({ alignItems: 'center', gap: 20, marginTop: 34, fontFamily: 'Sans', fontSize: 29 }, stars(mean, 36), box({}, mean.toFixed(1)), box({ color: colors.hint }, `from ${count(given.length, 'reader')}`))
				: community.reviewCount
				? signature(null, `Logged by ${count(community.reviewCount, 'reader')}`)
				: book?.year
				? signature(null, null, `First published ${book.year}`)
				: null
		]),
		{ versioned: url.searchParams.has('v'), missing: art.missing || !book }
	);
};
