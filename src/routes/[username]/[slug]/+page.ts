import { getEssay, listEssays } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { essayHref } from '$lib/links';
import { cachePublicly, required, settle, usernameParam } from '$lib/load';
import { renderEssay } from '$lib/markdown/render';
import { view } from '$lib/view.svelte';
import type { PageLoadEvent } from './$types';

export const load = view(async (event: PageLoadEvent) => {
	const username = usernameParam(event);
	const call = publicRpc(event.fetch);
	const [essay, others] = await Promise.all([
		required(getEssay(call, username, event.params.slug), 'This essay does not exist, or is no longer public.'),
		listEssays(call, username, { limit: 4 }).catch(() => null)
	]);
	settle(event, essay.author.username, essayHref(essay.author.username, essay.slug), essay.slug);
	cachePublicly(event);
	return {
		essay,
		rendered: await renderEssay(essay.content),
		more: (others?.items ?? []).filter((e) => e.id !== essay.id).slice(0, 3)
	};
});
