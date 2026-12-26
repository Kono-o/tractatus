import { normalizeUsername } from '$lib/api/credentials';
import { resizeCover } from '$lib/api/books';
import { getProfile, listEssays, listLogs } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { monthYear, readTime } from '$lib/format';
import { avatar, box, brief, card, facts, found, heading, huesOf, passage, photograph, roomOf, seedOf, sheet, shelf, sizeOf, slips, volume, watching } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A reader, with the books they stand by, or else what they last read or wrote. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const room = roomOf(size);
	const call = publicRpc(fetch);
	const username = normalizeUsername(params.username);
	const profile = await found(getProfile(call, username));
	const chosen = profile.favorites.length || !profile.logCount ? profile.favorites : ((await listLogs(call, username, { limit: 4 }))?.items ?? []);
	const books = await Promise.all(chosen.slice(0, 4).map((book) => volume(book.title, book.bookAuthor, resizeCover(book.coverUrl, 'L'))));
	const essays = books.length || !profile.essayCount ? [] : ((await listEssays(call, username, { limit: 3 }))?.items ?? []);
	const photo = books.length || essays.length || !profile.avatarUrl ? null : await photograph(room, { url: profile.avatarUrl, x: 50, y: 50 });

	const seed = seedOf(profile);
	const name = `@${profile.username}`;
	// The face goes beside the name when there is room for both, and above it when there is not.
	const large = Math.min(100, Math.round((room.words * 1.9) / name.length));
	const together = Math.min(100, Math.round(((room.words - 116) * 1.9) / name.length));
	const [face, { mood, paper }] = await Promise.all([photo ? null : avatar(profile, 92), huesOf(profile)]);
	const thing = photo ? null : (shelf(room, books) ?? (essays.length ? slips(room, essays.map((essay) => ({ title: essay.title || 'Untitled', note: `${readTime(essay.wordCount).replace(/~|s$/g, '')} read` }))) : watching(room)));
	return card(size, {
		kind: 'Reader',
		mood,
		moment: profile.userId,
		beside: [photo ?? sheet(room, seed, paper), thing],
		body: [
			...(face && together >= 66 ? [box({ alignItems: 'center', gap: 24 }, face, heading(name, together))] : [face, heading(name, large, face ? { marginTop: 22 } : {})]),
			profile.bio ? passage(brief(profile.bio, 120), 31) : null
		],
		foot:
			facts(
				profile.logCount && [profile.logCount, profile.logCount === 1 ? 'book' : 'books'],
				profile.finishedThisYear && [profile.goal ? `${profile.finishedThisYear} of ${profile.goal}` : profile.finishedThisYear, 'this year'],
				profile.essayCount && [profile.essayCount, profile.essayCount === 1 ? 'essay' : 'essays'],
				profile.followerCount && [profile.followerCount, profile.followerCount === 1 ? 'follower' : 'followers']
			) ?? (profile.joinedAt ? passage(`Here since ${monthYear(profile.joinedAt)}`, 27, { color: '#b3b0b5' }) : null),
		versioned: url.searchParams.has('v'),
		missing: books.some((book) => book.missing)
	});
};
