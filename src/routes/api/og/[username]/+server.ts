import { normalizeUsername } from '$lib/api/credentials';
import { resizeCover } from '$lib/api/books';
import { getProfile } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { count } from '$lib/format';
import { avatar, box, clip, colors, cover, found, heading, passage, png, seedOf, sheet, signature } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A reader: their endpaper across the top, their face on it, and the books they stand by. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const profile = await found(getProfile(publicRpc(fetch), normalizeUsername(params.username)));
	const [face, ...books] = await Promise.all([
		avatar(profile, 190),
		...profile.favorites.slice(0, 3).map((book) => cover(resizeCover(book.coverUrl, 'L'), book.title, 252))
	]);
	const name = profile.username;
	const largest = books.length ? 92 : 124;
	return png(
		box(
			{ position: 'relative', width: 1200, height: 630, flexDirection: 'column', background: colors.bg, color: colors.ink },
			sheet(seedOf(profile), 1200, 220),
			box({ position: 'absolute', left: 52, top: 112, padding: 10, borderRadius: 110, background: colors.bg }, face),
			books.length ? box({ position: 'absolute', right: 60, top: 152, gap: 20 }, ...books) : null,
			box(
				{ flexDirection: 'column', justifyContent: 'space-between', flex: 1, padding: '108px 60px 48px' },
				box(
					{ flexDirection: 'column', gap: 12, width: books.length ? 520 : 1080 },
					heading(name, Math.min(largest, Math.round((books.length ? 1000 : 2000) / name.length))),
					profile.bio ? passage(clip(profile.bio, books.length ? 64 : 130), 29, { lineHeight: 1.32 }) : null
				),
				signature(null, count(profile.essayCount, 'essay'), `${count(profile.logCount, 'book')} logged`)
			)
		),
		url.searchParams.has('v')
	);
};
