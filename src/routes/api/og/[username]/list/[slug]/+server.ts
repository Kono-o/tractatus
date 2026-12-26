import { resizeCover } from '$lib/api/books';
import { normalizeUsername } from '$lib/api/credentials';
import { getList } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { count } from '$lib/format';
import { MOODS } from '$lib/light';
import { avatar, card, clip, found, heading, momentOf, passage, row, signature, sizeOf, titleSize, volume, words } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A list: its first books, in their order. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const list = await found(getList(publicRpc(fetch), normalizeUsername(params.username), params.slug));
	const title = clip(list.title, 90);
	const [face, books] = await Promise.all([avatar(list.author, 54), Promise.all(list.books.slice(0, 3).map((book) => volume(book.title, resizeCover(book.coverUrl, 'L'))))]);
	return card(
		size,
		{ mood: books[0]?.mood ?? MOODS.lists, moment: momentOf(list.id), solids: row(books) },
		words(size, books.length ? 480 : 1000, [
			heading(title, titleSize(title, 92, 480)),
			list.description ? passage(clip(list.description, 90), 30, { marginTop: 18 }) : null,
			signature(face, list.author.username, count(list.bookCount, 'book'))
		]),
		{ versioned: url.searchParams.has('v'), missing: books.some((book) => book.missing) }
	);
};
