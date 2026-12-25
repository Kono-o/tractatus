import { normalizeOlid, resizeCover } from '$lib/api/books';
import { normalizeUsername } from '$lib/api/credentials';
import { getLog } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cloth } from '$lib/cloth';
import { shortDate } from '$lib/format';
import { avatar, box, clip, colors, cover, found, heading, passage, png, signature, spread, stars, titleSize } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A review: the book on its cloth, and what the reader said about it. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const log = await found(getLog(publicRpc(fetch), normalizeUsername(params.username), normalizeOlid(params.olid) ?? ''));
	const title = clip(log.title, 90);
	const words = log.spoilers ? '' : (log.review ?? '').trim();
	const [face, art] = await Promise.all([avatar(log.author, 52), cover(resizeCover(log.coverUrl, 'L'), log.title, 450, {}, true)]);
	const size = titleSize(title, words ? 64 : 92);
	return png(
		spread(
			box({ width: 430, height: 630, flexShrink: 0, alignItems: 'center', justifyContent: 'center', background: cloth(log.title).paper }, art),
			[
				heading(title, size),
				log.bookAuthor ? passage(clip(log.bookAuthor, 60), 28, { marginTop: 10, color: colors.hint }) : null,
				log.rating ? box({ marginTop: 26 }, stars(log.rating, 38)) : null,
				words ? passage(clip(words, title.length > 45 ? 130 : 170), 33, { marginTop: 26, color: colors.ink }) : null
			],
			signature(face, log.author.username, log.endDate ? `finished ${shortDate(log.endDate)}` : 'is reading this')
		),
		url.searchParams.has('v')
	);
};
