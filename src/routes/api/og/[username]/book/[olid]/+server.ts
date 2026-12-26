import { normalizeOlid, resizeCover } from '$lib/api/books';
import { normalizeUsername } from '$lib/api/credentials';
import { getLog } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { longDate } from '$lib/format';
import { avatar, byline, card, clip, found, heading, passage, roomOf, sheet, shelf, sizeOf, stars, titleSize, volume } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A review: what the reader said, large, and the book it was said about. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const room = roomOf(size);
	const log = await found(getLog(publicRpc(fetch), normalizeUsername(params.username), normalizeOlid(params.olid) ?? ''));
	const title = clip(log.title, 90);
	const said = log.spoilers ? '' : clip(log.review ?? '', title.length > 45 ? 120 : 165);
	const [face, art] = await Promise.all([avatar(log.author, 66), volume(log.title, log.bookAuthor, resizeCover(log.coverUrl, 'L'))]);
	const by = log.bookAuthor ? clip(log.bookAuthor, 50) : null;
	return card(size, {
		kind: said ? 'Review' : 'Reading diary',
		mood: art.mood,
		moment: log.id,
		beside: [sheet(room, log.id, art.mood), shelf(room, [art])],
		body: [
			log.rating ? stars(log.rating, 36, { marginBottom: 24 }) : null,
			said ? heading(said, said.length > 120 ? 41 : said.length > 80 ? 46 : said.length > 50 ? 54 : 66, { lineHeight: 1.17, letterSpacing: '-0.02em', textWrap: 'pretty' }) : heading(title, titleSize(title, 100, room.words)),
			said ? passage(by ? `${title}, ${by}` : title, 27) : by ? passage(by, 34, { marginTop: 16 }) : null
		],
		foot: byline(face, log.author.username, log.endDate ? `Finished ${longDate(log.endDate)}` : 'Reading it now'),
		versioned: url.searchParams.has('v'),
		missing: art.missing
	});
};
