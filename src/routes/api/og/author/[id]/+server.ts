import { error } from '@sveltejs/kit';
import { BookError, coverUrl, getAuthor, normalizeAuthorId } from '$lib/api/books';
import { box, clip, colors, hand, heading, passage, png, signature, spread, titleSize } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A writer: their best-known books, fanned out. */
export const GET: RequestHandler = async ({ params, fetch }) => {
	const id = normalizeAuthorId(params.id) ?? error(404, 'Nothing here.');
	const author = await getAuthor(fetch, id, 1, 'popular').catch((e: unknown) => {
		if (e instanceof BookError) error(e.kind === 'notFound' ? 404 : 503, e.message);
		throw e;
	});
	const name = clip(author.name, 60);
	return png(
		spread(
			box({ width: 560, height: 630, flexShrink: 0, background: colors.sky }, await hand(author.books.items.map((b) => ({ url: coverUrl(b.coverI, 'L'), title: b.title })), 340, 560)),
			[heading(name, titleSize(name, 92)), author.bio ? passage(clip(author.bio, 120), 30, { marginTop: 22 }) : null],
			signature(null, 'Books and reviews', null)
		),
		false
	);
};
