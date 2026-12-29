import { json } from '@sveltejs/kit';
import { portraits } from '$lib/server/portraits';
import type { RequestHandler } from './$types';

/** Portraits of up to four writers, `?name=Plato&name=Simone+Weil`: those of them that have a free one. */
export const GET: RequestHandler = async ({ url }) => {
	const { found, complete } = await portraits(url.searchParams.getAll('name'));
	return json(found, { headers: { 'access-control-allow-origin': '*', 'cache-control': complete ? 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=2592000' : 'public, max-age=60' } });
};
