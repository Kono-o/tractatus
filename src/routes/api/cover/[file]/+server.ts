import { COVER, coverFile } from '$lib/server/covers';
import type { RequestHandler } from './$types';

const DAY = 86_400;
/** The app shows these too, and reads their colours. */
const headers = { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' };

/** A book's cover, `<number>-M.jpg`. The number belongs to one picture for ever, so it may be kept for ever. */
export const GET: RequestHandler = async ({ params }) => {
	if (!COVER.test(params.file)) return new Response('There is no such cover.', { status: 404, headers });
	try {
		const data = await coverFile(params.file);
		if (!data) return new Response('There is no such cover.', { status: 404, headers: { ...headers, 'cache-control': `public, max-age=${DAY}, s-maxage=${DAY * 7}` } });
		return new Response(new Uint8Array(data), { headers: { ...headers, 'content-type': 'image/jpeg', 'cache-control': `public, max-age=${DAY * 365}, s-maxage=${DAY * 365}, immutable` } });
	} catch {
		// Slow is better than nothing.
		return new Response(null, { status: 307, headers: { ...headers, location: `https://covers.openlibrary.org/b/id/${params.file}`, 'cache-control': 'no-store' } });
	}
};
