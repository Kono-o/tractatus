import { getProfile, listEssays, listLogs } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cachePublicly, required, usernameParam } from '$lib/load';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
	const username = usernameParam(event);
	const call = publicRpc(event.fetch);
	const [profile, essays, logs] = await Promise.all([
		required(getProfile(call, username), `There is no reader called @${username}.`),
		required(listEssays(call, username, { limit: 20 }), ''),
		required(listLogs(call, username, { limit: 30 }), '')
	]);
	cachePublicly(event);
	return { profile, essays, logs };
};
