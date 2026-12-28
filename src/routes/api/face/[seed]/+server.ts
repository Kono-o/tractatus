import { error } from '@sveltejs/kit';
import { Resvg } from '@resvg/resvg-js';
import { marble } from '$lib/marble';
import type { RequestHandler } from './$types';

const SIDE = 192;

/** The pattern of whoever has no picture, for a phone to show beside a notification. */
export const GET: RequestHandler = ({ params }) => {
	if (!/^[\w-]{1,64}$/.test(params.seed)) error(404, 'There is nothing at this address.');
	const { ground, draw } = marble(params.seed);
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${ground}"/>${draw('f')}</svg>`;
	const png = new Resvg(svg, { fitTo: { mode: 'width', value: SIDE }, font: { loadSystemFonts: false } }).render().asPng();
	return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin', 'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable' } });
};
