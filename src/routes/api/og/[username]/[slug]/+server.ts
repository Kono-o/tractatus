import { normalizeUsername } from '$lib/api/credentials';
import { getEssay } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { longDate, readTime } from '$lib/format';
import type { Mood } from '$lib/light';
import { avatar, brief, byline, card, clip, found, heading, huesOf, page, passage, photograph, roomOf, seedOf, sheet, sizeOf, titleSize, watching } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** An essay: its title beside its picture, or beside its own first page. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const essay = await found(getEssay(publicRpc(fetch), normalizeUsername(params.username), params.slug));
	const title = clip(essay.title || 'Untitled', 150);
	const seed = seedOf(essay.author);
	const [face, picture, hues] = await Promise.all([avatar(essay.author, 66), essay.cover ? photograph(roomOf(size, true), essay.cover) : null, huesOf(essay.author)]);
	const room = roomOf(size, Boolean(picture));
	// What its author said of it, or on a card without the page, how it starts.
	const said = title.length < 80 ? essay.summary || (picture ? essay.excerpt : '') : '';
	return card(size, {
		kind: 'Essay',
		mood: (picture && essay.cover?.colors?.length === 5 ? essay.cover.colors : hues.mood) as Mood,
		moment: essay.id,
		photograph: Boolean(picture),
		beside: picture ? [picture] : [sheet(room, seed, hues.paper), page(room, `@${essay.author.username}`, essay.content) ?? watching(room)],
		body: [heading(title, titleSize(title, picture ? 88 : 96, room.words)), said ? passage(brief(said, title.length > 40 ? 90 : 120), 28) : null],
		foot: byline(face, essay.author.username, [longDate(essay.publishedAt), `${readTime(essay.wordCount).replace(/~|s$/g, '')} read`].filter(Boolean).join(', ')),
		versioned: url.searchParams.has('v'),
		missing: Boolean(essay.cover && !picture)
	});
};
