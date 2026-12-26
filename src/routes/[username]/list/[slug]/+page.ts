import { getList } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cachePublicly, required, usernameParam } from '$lib/load';
import { view } from '$lib/view.svelte';
import type { PageLoadEvent } from './$types';

export const load = view(async (event: PageLoadEvent) => {
	const username = usernameParam(event);
	const list = await required(getList(publicRpc(event.fetch), username, event.params.slug), 'This list does not exist, or is not public.');
	cachePublicly(event);
	return { list };
});
