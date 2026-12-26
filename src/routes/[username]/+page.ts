import { getProfile, listEssays, listLogs } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cachePublicly, required, usernameParam } from '$lib/load';
import { view } from '$lib/view.svelte';
import type { PageLoadEvent } from './$types';

export const load = view(async (event: PageLoadEvent) => {
	const username = usernameParam(event);
	const call = publicRpc(event.fetch);
	const [profile, essays, logs] = await Promise.all([
		required(getProfile(call, username), `There is no reader called @${username}.`),
		required(listEssays(call, username, { limit: 20 }), ''),
		required(listLogs(call, username, { limit: 30 }), '')
	]);
	cachePublicly(event);
	return { profile, essays, logs };
});
