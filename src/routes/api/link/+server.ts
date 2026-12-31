import { json } from '@sveltejs/kit';
import type { Result } from '$lib/api/schema';
import { pageInfo } from '$lib/server/page-info';
import { headers, identify, readCapped, refuse } from '$lib/server/uploads';
import type { RequestHandler } from './$types';

const MAX_BYTES = 4096;

export const OPTIONS: RequestHandler = () => new Response(null, { status: 204, headers });

/** What a link leads to, for the card a writer is making of it. */
export const POST: RequestHandler = async ({ request, fetch }) => {
	if (Number(request.headers.get('content-length')) > MAX_BYTES) return refuse(400, 'That is not a web address.');
	const raw = await readCapped(request, MAX_BYTES);
	if (!raw) return refuse(400, 'That is not a web address.');
	const address = new TextDecoder().decode(raw).trim();
	if (address.length > 2000 || !URL.canParse(address)) return refuse(400, 'That is not a web address.');
	const protocol = new URL(address).protocol;
	if (protocol !== 'https:' && protocol !== 'http:') return refuse(400, 'That is not a web address.');
	const user = await identify(request, fetch);
	if (!user) return refuse(401, 'Your session expired. Sign in again.');
	const counted = await user.rpc<Result<object>>('take_lookup').catch(() => null);
	if (!counted?.ok) return refuse(429, counted?.message ?? 'Try again in a moment.');
	try {
		return json({ ok: true, ...(await pageInfo(address)) }, { headers });
	} catch {
		return refuse(422, 'That page did not say anything about itself.');
	}
};
