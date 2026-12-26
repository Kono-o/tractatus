import { normalizeOlid, resizeCover } from '$lib/api/books';
import { normalizeUsername } from '$lib/api/credentials';
import { getLog } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { shortDate } from '$lib/format';
import { avatar, box, card, clip, colors, found, heading, momentOf, passage, signature, sizeOf, standing, stars, titleSize, volume, words } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A review: what the reader said, large, and the book it was said about. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const log = await found(getLog(publicRpc(fetch), normalizeUsername(params.username), normalizeOlid(params.olid) ?? ''));
	const title = clip(log.title, 90);
	const said = log.spoilers ? '' : clip(log.review ?? '', title.length > 45 ? 120 : 165);
	const [face, art] = await Promise.all([avatar(log.author, 54), volume(log.title, resizeCover(log.coverUrl, 'L'))]);
	const by = log.bookAuthor ? clip(log.bookAuthor, 50) : null;
	return card(
		size,
		{ mood: art.mood, moment: momentOf(log.id), solids: [standing(art, 460, 965, 318)] },
		words(size, 690, [
			log.rating ? box({ marginBottom: 26 }, stars(log.rating, 46)) : null,
			said ? heading(said, said.length > 90 ? 45 : said.length > 50 ? 54 : 68, { lineHeight: 1.12, letterSpacing: '-0.022em' }) : heading(title, titleSize(title, 100, 690)),
			said ? passage(by ? `${title}, ${by}` : title, 28, { marginTop: 22 }) : by ? passage(by, 34, { marginTop: 16, color: colors.muted }) : null,
			signature(face, log.author.username, log.endDate ? `finished ${shortDate(log.endDate)}` : 'is reading this')
		]),
		{ versioned: url.searchParams.has('v'), missing: art.missing }
	);
};
