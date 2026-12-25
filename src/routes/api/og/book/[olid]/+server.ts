import { error } from '@sveltejs/kit';
import { coverUrl, normalizeOlid, openLibraryBook, resizeCover } from '$lib/api/books';
import { getBookPage } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { count } from '$lib/format';
import { box, card, clip, colors, cover, found, png, titleSize } from '$lib/server/og';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const olid = normalizeOlid(params.olid) ?? error(404, 'Nothing here.');
	const [book, community] = await Promise.all([openLibraryBook(fetch, olid).catch(() => null), found(getBookPage(publicRpc(fetch), olid))]);
	const [review] = community.reviews;
	const title = clip(book?.title ?? review?.title ?? error(404, 'Nothing here.'), 110);
	const author = book?.author ?? review?.bookAuthor;
	return png(
		card(
			box(
				{ alignItems: 'center', gap: 56, width: '100%' },
				await cover(coverUrl(book?.coverI, 'L') ?? resizeCover(review?.coverUrl, 'L'), title, 340),
				box(
					{ flexDirection: 'column', gap: 20, flex: 1 },
					box({ fontFamily: 'DM', fontSize: titleSize(title, 72), lineHeight: 1.1 }, title),
					author ? box({ fontFamily: 'Serif', fontSize: 32, color: colors.muted }, clip(author, 60)) : null
				)
			),
			community.reviewCount ? `Logged by ${count(community.reviewCount, 'reader')}` : 'Books on Tractatus',
			book?.year ? String(book.year) : null
		),
		url.searchParams.has('v')
	);
};
