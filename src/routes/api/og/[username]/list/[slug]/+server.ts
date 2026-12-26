import { resizeCover } from '$lib/api/books';
import { normalizeUsername } from '$lib/api/credentials';
import { getList } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { count } from '$lib/format';
import { MOODS } from '$lib/light';
import { avatar, brief, byline, card, clip, found, heading, passage, roomOf, sheet, shelf, sizeOf, titleSize, volume, watching } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A list: its first books, in their order. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const room = roomOf(size);
	const list = await found(getList(publicRpc(fetch), normalizeUsername(params.username), params.slug));
	const title = clip(list.title, 90);
	const [face, books] = await Promise.all([avatar(list.author, 66), Promise.all(list.books.slice(0, 4).map((book) => volume(book.title, book.bookAuthor, resizeCover(book.coverUrl, 'L'))))]);
	const mood = books[0]?.mood ?? MOODS.lists;
	return card(size, {
		kind: 'List',
		mood,
		moment: list.id,
		beside: [sheet(room, list.id, mood), shelf(room, books) ?? watching(room)],
		body: [heading(title, titleSize(title, 96, room.words)), list.description ? passage(brief(list.description, title.length > 40 ? 90 : 130)) : null],
		foot: byline(face, list.author.username, list.bookCount ? count(list.bookCount, 'book') : 'No books yet'),
		versioned: url.searchParams.has('v'),
		missing: books.some((book) => book.missing)
	});
};
