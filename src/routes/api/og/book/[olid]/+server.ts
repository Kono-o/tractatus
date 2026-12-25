import { error } from '@sveltejs/kit';
import { coverUrl, normalizeOlid, openLibraryBook, resizeCover } from '$lib/api/books';
import { getBookPage } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cloth } from '$lib/cloth';
import { count } from '$lib/format';
import { box, clip, cover, found, heading, passage, png, signature, titleSize } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A book: the whole card is its binding cloth, with the jacket laid on it. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const olid = normalizeOlid(params.olid) ?? error(404, 'Nothing here.');
	const [book, community] = await Promise.all([openLibraryBook(fetch, olid).catch(() => null), found(getBookPage(publicRpc(fetch), olid))]);
	const [review] = community.reviews;
	const full = book?.title ?? review?.title ?? error(404, 'Nothing here.');
	const title = clip(full, 110);
	const author = book?.author ?? review?.bookAuthor;
	const { paper, ink } = cloth(full);
	return png(
		box(
			{ position: 'relative', width: 1200, height: 630, background: paper, color: ink },
			box(
				{ flexDirection: 'column', justifyContent: 'space-between', width: 760, height: 630, padding: '64px 40px 48px 64px' },
				box(
					{ flexDirection: 'column', gap: 20 },
					heading(title, titleSize(title, 104)),
					author ? passage(clip(author, 60), 36, { color: ink, opacity: 0.8 }) : null
				),
				signature(null, community.reviewCount ? `Logged by ${count(community.reviewCount, 'reader')}` : book?.year ? `First published ${book.year}` : null, null, { ink, hint: ink })
			),
			await cover(coverUrl(book?.coverI, 'L') ?? resizeCover(review?.coverUrl, 'L'), full, 500, { position: 'absolute', right: 66, top: 62, transform: 'rotate(3deg)' }, true)
		),
		url.searchParams.has('v')
	);
};
