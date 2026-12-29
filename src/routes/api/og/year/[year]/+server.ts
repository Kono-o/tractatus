import { error } from '@sveltejs/kit';
import { API_BASE } from '$lib/api/v1';
import { handle } from '$lib/server/api';
import { refuse, headers, identify } from '$lib/server/uploads';
import { counted, paperAsked, sceneOf, shapeOf, yearPicture } from '$lib/server/year';
import type { Year } from '$lib/api/schema';
import type { RequestHandler } from './$types';

const mine = { ...headers, 'access-control-allow-headers': 'authorization', 'access-control-allow-methods': 'GET' };
export const OPTIONS: RequestHandler = () => new Response(null, { status: 204, headers: mine });

/** One slide of the reader's own year as a picture. Whether they share it is up to them, so nobody else gets it. */
export const GET: RequestHandler = async ({ params, url, request, fetch }) => {
	if (!/^\d{4}$/.test(params.year)) error(404, 'Nothing here.');
	const zone = url.searchParams.get('zone') ?? 'UTC';
	let y: Year | null;
	if (/^Bearer trt_/.test(request.headers.get('authorization') ?? '')) {
		// A script with a key. The API knows about those, and how much they may ask for.
		const asked = new URL(`${API_BASE}/me/year?${new URLSearchParams({ year: params.year, zone })}`, url);
		const answer = await handle(new Request(asked, { headers: { authorization: request.headers.get('authorization')! } }), asked, fetch);
		if (!answer.ok) return answer;
		y = await answer.json();
	} else {
		const reader = await identify(request, fetch);
		if (!reader) return refuse(401, 'Sign in to have your year drawn.');
		y = await reader.rpc<Year | null>('my_year', { p_year: Number(params.year), p_zone: zone });
	}
	y &&= await counted(y);
	const id = y && sceneOf(y, url.searchParams.get('scene'));
	if (!y || !id) return refuse(404, 'There is nothing to draw for that.');
	const { picture } = await yearPicture(y, id, shapeOf(url), paperAsked(url.searchParams.get('paper')));
	return new Response(picture as Uint8Array<ArrayBuffer>, { headers: { ...mine, 'content-type': 'image/jpeg' } });
};
