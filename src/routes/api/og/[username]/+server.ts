import { normalizeUsername } from '$lib/api/credentials';
import { resizeCover } from '$lib/api/books';
import { getProfile } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { count } from '$lib/format';
import { fromSeed } from '$lib/light';
import { avatar, card, clip, found, heading, momentOf, passage, row, seedOf, signature, sizeOf, volume, words } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A reader, with the books they stand by. Without any, their face takes the room. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const profile = await found(getProfile(publicRpc(fetch), normalizeUsername(params.username)));
	const name = profile.username;
	const books = await Promise.all(profile.favorites.slice(0, 3).map((book) => volume(book.title, resizeCover(book.coverUrl, 'L'))));
	const alone = size.width === size.height ? { across: 540, left: 270, top: 140 } : { across: 660, left: 690, top: 70 };
	const face = await (books.length ? avatar(profile, 128, { marginBottom: 24 }) : avatar(profile, alone.across, { position: 'absolute', left: alone.left, top: alone.top, boxShadow: '0 0 120px rgba(0,0,0,0.45)' }));
	const facts = [profile.essayCount && count(profile.essayCount, 'essay'), profile.logCount && `${count(profile.logCount, 'book')} logged`].filter(Boolean) as string[];
	return card(
		size,
		{ mood: fromSeed(seedOf(profile)), moment: momentOf(profile.userId), solids: row(books) },
		words(
			size,
			books.length ? 470 : 600,
			[
				books.length ? face : null,
				heading(name, Math.min(112, Math.round((books.length ? 960 : 1200) / name.length))),
				profile.bio ? passage(clip(profile.bio, 90), 30, { marginTop: 14 }) : null,
				facts.length ? signature(null, facts[0], facts[1]) : null
			],
			books.length ? [] : [face]
		),
		{ versioned: url.searchParams.has('v'), missing: books.some((book) => book.missing) }
	);
};
