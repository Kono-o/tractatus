import { getFeed, getPopularBooks, getRecentLists } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cachePublicly, required } from '$lib/load';
import { view } from '$lib/view.svelte';
import type { PageLoadEvent } from './$types';

export const load = view(async (event: PageLoadEvent) => {
	const call = publicRpc(event.fetch);
	const [feed, popular, lists] = await Promise.all([
		required(getFeed(call, { kind: 'log', limit: 20 }), ''),
		getPopularBooks(call).catch(() => []),
		getRecentLists(call, 6).catch(() => [])
	]);
	cachePublicly(event);
	return { feed, popular, lists };
});
