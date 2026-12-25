import { getTagFeed } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cleanTag } from '$lib/tags';
import { bookplate, found, png } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** A subject. The words are only drawn for tags someone has used. */
export const GET: RequestHandler = async ({ params, fetch }) => {
	const tag = cleanTag(params.tag);
	const feed = await found(getTagFeed(publicRpc(fetch), tag, { limit: 1 }));
	await found(Promise.resolve(feed.items[0]));
	const words = tag.replaceAll('-', ' ');
	return png(bookplate(tag, words[0].toUpperCase() + words.slice(1), 'Essays on the subject'), false);
};
