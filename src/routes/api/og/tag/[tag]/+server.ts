import { getTagFeed } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { readTime } from '$lib/format';
import { fromSeed } from '$lib/light';
import { cleanTag } from '$lib/tags';
import { card, found, heading, passage, roomOf, sheet, sizeOf, slips, titleSize } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A subject, and the newest essays on it. The words are only drawn for tags someone has used. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const room = roomOf(size);
	const tag = cleanTag(params.tag);
	const { items } = await found(getTagFeed(publicRpc(fetch), tag, { limit: 3 }));
	const essays = items.flatMap((item) => (item.kind === 'essay' ? [item] : []));
	await found(Promise.resolve(essays[0]));
	const name = tag.replaceAll('-', ' ');
	const title = name[0].toUpperCase() + name.slice(1);
	return card(size, {
		kind: 'Subject',
		mood: fromSeed(tag),
		moment: tag,
		beside: [sheet(room, tag, fromSeed(tag)), slips(room, essays.map((essay) => ({ title: essay.title || 'Untitled', note: `@${essay.author.username}, ${readTime(essay.wordCount).replace(/~|s$/g, '')} read` })))],
		body: [heading(title, titleSize(title, 120, room.words)), passage(essays.length > 1 ? 'The newest essays on the subject.' : 'An essay on the subject.', 33)]
	});
};
