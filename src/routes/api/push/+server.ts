import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { publicRpc } from '$lib/api/rpc';
import { deliver, isKnown, publicKey, same, tell, type Device, type What } from '$lib/server/push';
import type { RequestHandler } from './$types';

/** The key a device has to be given before it listens to us. 404 where nobody has made one. */
export const GET: RequestHandler = () => {
	const headers = { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=0, s-maxage=3600' };
	if (!env.VAPID_PRIVATE_KEY) return json({ message: 'Notifications are not set up here.' }, { status: 404, headers: { ...headers, 'cache-control': 'no-store' } });
	return json({ key: publicKey(env.VAPID_PRIVATE_KEY) }, { headers });
};

/** Only for the database, which says what happened and whom to tell. See supabase/migrations/0021_push.sql. */
export const POST: RequestHandler = async ({ request, url, fetch }) => {
	const own = env.VAPID_PRIVATE_KEY;
	if (!own || !env.PUSH_SECRET || !same(request.headers.get('authorization') ?? '', `Bearer ${env.PUSH_SECRET}`)) return json({ message: 'Not for you.' }, { status: 401 });
	const payload = (await request.json().catch(() => null)) as { what?: What; to?: unknown } | null;
	if (!payload || typeof payload !== 'object' || !payload.what || typeof payload.what !== 'object' || !payload.what.actor || !Array.isArray(payload.to)) {
		return json({ message: 'Invalid push payload.' }, { status: 400 });
	}
	const { what, to } = payload as { what: What; to: Device[] };
	const news = tell(what, url.origin);
	if (!news) return json({ sent: 0 });
	const { sent, gone } = await deliver(news, to.filter(isKnown), own, url.origin);
	if (gone.length) await publicRpc(fetch)('drop_push', { p_endpoints: gone }).catch((e) => console.error(JSON.stringify({ source: 'push', message: String(e) })));
	return json({ sent, gone: gone.length });
};
