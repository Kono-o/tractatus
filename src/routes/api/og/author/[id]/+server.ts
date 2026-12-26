import { error } from '@sveltejs/kit';
import { BookError, coverUrl, getAuthor, normalizeAuthorId } from '$lib/api/books';
import { MOODS } from '$lib/light';
import { card, clip, found, heading, momentOf, passage, row, sizeOf, titleSize, volume, words } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A writer: their best-known books in a row. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const id = normalizeAuthorId(params.id) ?? error(404, 'Nothing here.');
	const author = await found(
		getAuthor(fetch, id, 1, 'popular').catch((e: unknown) => {
			if (e instanceof BookError) error(e.kind === 'notFound' ? 404 : 503, e.message);
			throw e;
		})
	);
	const name = clip(author.name, 60);
	const books = await Promise.all(author.books.items.slice(0, 3).map((book) => volume(book.title, coverUrl(book.coverI, 'L'))));
	return card(
		size,
		{ mood: books[0]?.mood ?? MOODS.books, moment: momentOf(id), solids: row(books) },
		words(size, books.length ? 480 : 1000, [heading(name, titleSize(name, 100, 480)), author.bio ? passage(clip(author.bio, 100), 30, { marginTop: 20 }) : null]),
		{ missing: books.some((book) => book.missing) }
	);
};
