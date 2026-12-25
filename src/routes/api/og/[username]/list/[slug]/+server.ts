import { resizeCover } from '$lib/api/books';
import { normalizeUsername } from '$lib/api/credentials';
import { getList } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { count } from '$lib/format';
import { avatar, box, card, clip, colors, cover, found, png, titleSize } from '$lib/server/og';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const list = await found(getList(publicRpc(fetch), normalizeUsername(params.username), params.slug));
	const title = clip(list.title, 90);
	const [face, ...covers] = await Promise.all([
		avatar(list.author, 44),
		...list.books.slice(0, 3).map((b) => cover(resizeCover(b.coverUrl, 'L'), b.title, 270))
	]);
	return png(
		card(
			box(
				{ alignItems: 'center', gap: 44, width: '100%' },
				box(
					{ flexDirection: 'column', gap: 16, flex: 1 },
					box({ fontFamily: 'DM', fontSize: titleSize(title, 64), lineHeight: 1.12 }, title),
					list.description ? box({ fontFamily: 'Serif', fontSize: 26, lineHeight: 1.45, color: colors.muted }, clip(list.description, 110)) : null
				),
				covers.length ? box({ gap: 16, flexShrink: 0 }, ...covers) : null
			),
			box({ alignItems: 'center', gap: 16 }, face, list.author.username),
			count(list.bookCount, 'book')
		),
		url.searchParams.has('v')
	);
};
