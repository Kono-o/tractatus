import { error } from '@sveltejs/kit';
import { normalizeUsername } from '$lib/api/credentials';
import { getSharedYear } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { found } from '$lib/server/og';
import { counted, paperAsked, sceneOf, shapeOf, yearCard, yearPicture } from '$lib/server/year';
import type { RequestHandler } from './$types';

/** A year that its reader has made a link to: the picture that goes with the link, or with `scene` one of its slides. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	if (!/^\d{4}$/.test(params.year)) error(404, 'Nothing here.');
	const y = await counted(await found(getSharedYear(publicRpc(fetch), normalizeUsername(params.username), Number(params.year))));
	const scene = url.searchParams.get('scene');
	if (!scene) {
		const card = await yearCard(y, false);
		// They may take the link back, and then the picture has to go soon as well.
		card.headers.set('cache-control', 'public, max-age=300, s-maxage=600');
		return card;
	}
	const id = sceneOf(y, scene);
	if (!id) error(404, 'Nothing here.');
	const { picture } = await yearPicture(y, id, shapeOf(url), paperAsked(url.searchParams.get('paper')));
	return new Response(picture as Uint8Array<ArrayBuffer>, { headers: { 'content-type': 'image/jpeg', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=300, s-maxage=600' } });
};
