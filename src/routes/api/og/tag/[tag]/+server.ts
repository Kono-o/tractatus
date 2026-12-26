import { getTagFeed } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { fromSeed } from '$lib/light';
import { cleanTag } from '$lib/tags';
import { card, found, heading, leaf, momentOf, passage, sheaf, sizeOf, titleSize, words } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A subject, and the newest pages on it. The words are only drawn for tags someone has used. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const size = sizeOf(url);
	const tag = cleanTag(params.tag);
	const { items } = await found(getTagFeed(publicRpc(fetch), tag, { limit: 3 }));
	const essays = items.flatMap((item) => (item.kind === 'essay' ? [item] : []));
	await found(Promise.resolve(essays[0]));
	const name = tag.replaceAll('-', ' ');
	const title = name[0].toUpperCase() + name.slice(1);
	const pages = await Promise.all(essays.map((essay) => leaf(essay.title || 'Untitled', essay.author.username, essay.lead || essay.excerpt)));
	return card(size, { mood: fromSeed(tag), moment: momentOf(tag), solids: sheaf(tag, pages.reverse()) }, words(size, 560, [heading(title, titleSize(title, 116, 560)), passage('Essays on the subject', 34, { marginTop: 18 })]));
};
