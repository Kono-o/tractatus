import { json } from '@sveltejs/kit';
import { getFeed } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import type { RequestHandler } from './$types';

/** For an uptime monitor: 200 when a real read works, 503 when it does not. */
export const GET: RequestHandler = async ({ fetch }) => {
	const started = Date.now();
	const ok = await getFeed(publicRpc(fetch), { limit: 1 }).then(() => true, () => false);
	return json({ ok, version: __APP_VERSION__, databaseMs: Date.now() - started }, { status: ok ? 200 : 503, headers: { 'cache-control': 'no-store' } });
};
