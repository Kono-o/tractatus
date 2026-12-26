import { error } from '@sveltejs/kit';
import { coverUrl, normalizeOlid, openLibraryBook, resizeCover, usualCover } from '$lib/api/books';
import { getBookPage, getBookStats } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { brief, card, clip, facts, found, heading, passage, roomOf, sheet, shelf, sizeOf, titleSize, verdict, volume } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A book, on paper in the colours of its own cover. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const room = roomOf(size);
	const olid = normalizeOlid(params.olid) ?? error(404, 'Nothing here.');
	const call = publicRpc(fetch);
	const [book, community, stats] = await Promise.all([openLibraryBook(fetch, olid).catch(() => null), found(getBookPage(call, olid)), found(getBookStats(call, olid))]);
	const [review] = community.reviews;
	const full = book?.title ?? review?.title ?? error(404, 'Nothing here.');
	const title = clip(full, 110);
	const author = book?.author ?? review?.bookAuthor;
	const art = await volume(full, author, coverUrl(usualCover(community.reviews) ?? book?.coverI, 'L') ?? resizeCover(review?.coverUrl, 'L'));
	return card(size, {
		kind: 'Book',
		mood: art.mood,
		moment: olid,
		beside: [sheet(room, olid, art.mood), shelf(room, [art])],
		body: [
			heading(title, titleSize(title, 108, room.words)),
			author ? passage([clip(author, 60), book?.year].filter(Boolean).join(', '), 35, { marginTop: 18 }) : null,
			book?.description && title.length < 60 ? passage(brief(book.description, 110), 27, { marginTop: 16, color: '#b3b0b5' }) : null
		],
		foot: stats.average
			? verdict(stats.average, stats)
			: facts(community.reviewCount && [community.reviewCount, community.reviewCount === 1 ? 'reader' : 'readers'], book?.pages && [book.pages, 'pages'], book?.editions && [book.editions, book.editions === 1 ? 'edition' : 'editions']),
		versioned: url.searchParams.has('v'),
		missing: art.missing || !book
	});
};
