import { getEssay, listEssays } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cachePublicly, required, usernameParam } from '$lib/load';
import { renderEssay } from '$lib/markdown/render';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
	const username = usernameParam(event);
	const call = publicRpc(event.fetch);
	const [essay, others] = await Promise.all([
		required(getEssay(call, username, event.params.slug), 'This essay does not exist, or is no longer public.'),
		listEssays(call, username, { limit: 4 }).catch(() => null)
	]);
	cachePublicly(event);
	return {
		essay,
		rendered: await renderEssay(essay.content),
		more: (others?.items ?? []).filter((e) => e.id !== essay.id).slice(0, 3)
	};
};
