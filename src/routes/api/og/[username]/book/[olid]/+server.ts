import { normalizeOlid, resizeCover } from '$lib/api/books';
import { normalizeUsername } from '$lib/api/credentials';
import { getLog } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { longDate } from '$lib/format';
import { avatar, box, card, clip, colors, cover, found, png, stars, titleSize } from '$lib/server/og';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const log = await found(getLog(publicRpc(fetch), normalizeUsername(params.username), normalizeOlid(params.olid) ?? ''));
	const title = clip(log.title, 100);
	const [face, art] = await Promise.all([avatar(log.author, 44), cover(resizeCover(log.coverUrl, 'L'), log.title, 330)]);
	return png(
		card(
			box(
				{ alignItems: 'center', gap: 48, width: '100%' },
				art,
				box(
					{ flexDirection: 'column', gap: 16, flex: 1 },
					box({ fontFamily: 'DM', fontSize: titleSize(title, 60), lineHeight: 1.12 }, title),
					log.bookAuthor ? box({ fontSize: 24, color: colors.hint }, clip(log.bookAuthor, 60)) : null,
					log.rating ? stars(log.rating, 34) : null,
					log.review && !log.spoilers ? box({ fontFamily: 'Serif', fontSize: 27, lineHeight: 1.5, color: colors.muted }, clip(log.review, 150)) : null
				)
			),
			box({ alignItems: 'center', gap: 16 }, face, log.author.username),
			log.endDate ? `Finished ${longDate(log.endDate)}` : 'Reading now'
		),
		url.searchParams.has('v')
	);
};
