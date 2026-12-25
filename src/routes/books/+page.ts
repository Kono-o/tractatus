import { getFeed, getPopularBooks, getRecentLists } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cachePublicly, required } from '$lib/load';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
	const call = publicRpc(event.fetch);
	const [feed, popular, lists] = await Promise.all([
		required(getFeed(call, { kind: 'log', limit: 20 }), ''),
		getPopularBooks(call).catch(() => []),
		getRecentLists(call, 6).catch(() => [])
	]);
	cachePublicly(event);
	return { feed, popular, lists };
};
