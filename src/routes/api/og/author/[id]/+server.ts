import { error } from '@sveltejs/kit';
import { BookError, coverUrl, getAuthor, normalizeAuthorId } from '$lib/api/books';
import { MOODS } from '$lib/light';
import { brief, card, clip, facts, found, heading, passage, roomOf, sheet, shelf, sizeOf, titleSize, volume, watching } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A writer: their best-known books. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const room = roomOf(size);
	const id = normalizeAuthorId(params.id) ?? error(404, 'Nothing here.');
	const author = await found(
		getAuthor(fetch, id, 1, 'popular').catch((e: unknown) => {
			if (e instanceof BookError) error(e.kind === 'notFound' ? 404 : 503, e.message);
			throw e;
		})
	);
	const name = clip(author.name, 60);
	const books = await Promise.all(author.books.items.slice(0, 4).map((book) => volume(book.title, name, coverUrl(book.coverI, 'L'))));
	const mood = books[0]?.mood ?? MOODS.books;
	// Open Library writes a date however somebody typed it. Only the year is sure to fit.
	const [born, died] = [author.born, author.died].map((date) => date?.match(/\d{4}/)?.[0]);
	return card(size, {
		kind: 'Author',
		mood,
		moment: id,
		beside: [sheet(room, id, mood), shelf(room, books) ?? watching(room)],
		body: [heading(name, titleSize(name, 104, room.words)), author.bio ? passage(brief(author.bio, 140)) : null],
		foot: facts(author.books.total && [author.books.total, author.books.total === 1 ? 'book' : 'books'], born ? [born, 'born'] : null, died ? [died, 'died'] : null),
		missing: books.some((book) => book.missing)
	});
};
