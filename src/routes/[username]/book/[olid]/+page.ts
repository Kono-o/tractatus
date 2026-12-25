import { error, redirect } from '@sveltejs/kit';
import { getLog } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { normalizeOlid } from '$lib/api/books';
import { cachePublicly, required, usernameParam } from '$lib/load';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
	const username = usernameParam(event);
	const olid = normalizeOlid(event.params.olid);
	if (!olid) error(404, 'There is nothing at this address.');
	if (olid !== event.params.olid) redirect(308, `/@${username}/book/${olid}`);
	const log = await required(getLog(publicRpc(event.fetch), username, olid), `@${username} has not logged this book.`);
	cachePublicly(event);
	return { log };
};
