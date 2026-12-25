import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const ssr = false;

export const load: PageLoad = ({ params, url }) => {
	if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.id)) error(404, 'There is nothing at this address.');
	return { id: params.id.toLowerCase(), isNew: url.searchParams.has('new') };
};
