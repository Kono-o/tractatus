import { error, redirect } from '@sveltejs/kit';
import { getLog } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { normalizeOlid } from '$lib/api/books';
import { reviewHref } from '$lib/links';
import { cachePublicly, required, settle, usernameParam } from '$lib/load';
import { view } from '$lib/view.svelte';
import type { PageLoadEvent } from './$types';

export const load = view(async (event: PageLoadEvent) => {
	const username = usernameParam(event);
	const olid = normalizeOlid(event.params.olid);
	if (!olid) error(404, 'There is nothing at this address.');
	if (olid !== event.params.olid) redirect(308, `/@${username}/book/${olid}`);
	const log = await required(getLog(publicRpc(event.fetch), username, olid), `@${username} has not logged this book.`);
	settle(event, log.author.username, reviewHref(log.author.username, olid));
	cachePublicly(event);
	return { log };
});
