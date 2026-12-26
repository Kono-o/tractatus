import { redirect } from '@sveltejs/kit';
import { getPopularTags, getTagFeed } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { tagHref } from '$lib/links';
import { cachePublicly, required } from '$lib/load';
import { cleanTag } from '$lib/tags';
import { view } from '$lib/view.svelte';
import type { PageLoadEvent } from './$types';

export const load = view(async (event: PageLoadEvent) => {
	const tag = cleanTag(event.params.tag);
	if (!tag) redirect(307, '/');
	if (tag !== event.params.tag) redirect(308, tagHref(tag));
	const call = publicRpc(event.fetch);
	const [feed, tags] = await Promise.all([required(getTagFeed(call, tag), ''), getPopularTags(call).catch(() => [])]);
	cachePublicly(event);
	return { tag, feed, others: tags.filter((t) => t.tag !== tag) };
});
