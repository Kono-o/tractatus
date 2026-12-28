import { getSharedYear } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { sharedYearHref } from '$lib/links';
import { cachePublicly, required, settle, usernameParam } from '$lib/load';
import { view } from '$lib/view.svelte';
import type { PageLoadEvent } from './$types';

export const load = view(async (event: PageLoadEvent) => {
	const username = usernameParam(event);
	const number = /^\d{4}$/.test(event.params.year) ? Number(event.params.year) : 0;
	const year = await required(getSharedYear(publicRpc(event.fetch), username, number), `@${username} has not shared this year, or no longer does.`);
	settle(event, year.reader.username, sharedYearHref(year.reader.username, number));
	cachePublicly(event);
	return { year };
});
