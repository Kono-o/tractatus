import { getFeed, getPopularTags } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cachePublicly, required } from '$lib/load';
import { view } from '$lib/view.svelte';
import type { PageLoadEvent } from './$types';

export const load = view(async (event: PageLoadEvent) => {
	const call = publicRpc(event.fetch);
	const [feed, reviews, tags] = await Promise.all([
		required(getFeed(call, { kind: 'essay', limit: 15 }), ''),
		// The rail is a bonus; the page stands without it.
		getFeed(call, { kind: 'log', limit: 7 }).catch(() => null),
		getPopularTags(call, 10).catch(() => [])
	]);
	cachePublicly(event);
	return { feed, reviews: reviews?.items ?? [], tags: tags.map((t) => t.tag) };
});
