import { getProfile, listEssays, listLogs } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { profileHref } from '$lib/links';
import { cachePublicly, required, settle, usernameParam } from '$lib/load';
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
	settle(event, profile.username, profileHref(profile.username));
	cachePublicly(event);
	return { profile, essays, logs };
});
