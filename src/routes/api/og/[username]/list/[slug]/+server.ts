import { resizeCover } from '$lib/api/books';
import { normalizeUsername } from '$lib/api/credentials';
import { getList } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { count } from '$lib/format';
import { avatar, box, clip, colors, found, hand, heading, passage, png, signature, spread, titleSize } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A list: its first books, fanned out. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const list = await found(getList(publicRpc(fetch), normalizeUsername(params.username), params.slug));
	const title = clip(list.title, 90);
	const [face, books] = await Promise.all([
		avatar(list.author, 52),
		hand(list.books.map((b) => ({ url: resizeCover(b.coverUrl, 'L'), title: b.title })), 340, 560)
	]);
	return png(
		spread(
			box({ width: 560, height: 630, flexShrink: 0, background: colors.apricot }, books),
			[heading(title, titleSize(title, 80)), list.description ? passage(clip(list.description, 110), 30, { marginTop: 22 }) : null],
			signature(face, list.author.username, count(list.bookCount, 'book'))
		),
		url.searchParams.has('v')
	);
};
