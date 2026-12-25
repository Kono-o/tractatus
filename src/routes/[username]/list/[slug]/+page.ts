import { getList } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { cachePublicly, required, usernameParam } from '$lib/load';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
	const username = usernameParam(event);
	const list = await required(getList(publicRpc(event.fetch), username, event.params.slug), 'This list does not exist, or is not public.');
	cachePublicly(event);
	return { list };
};
