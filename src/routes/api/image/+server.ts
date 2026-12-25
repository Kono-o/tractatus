import { json } from '@sveltejs/kit';
import type { Result } from '$lib/api/schema';
import { put, remove, storageConfigured } from '$lib/server/r2';
import { headers, identify, refuse, sniff } from '$lib/server/uploads';
import type { RequestHandler } from './$types';

/** Vercel stops at 4.5 MB. The browser shrinks photographs long before that. */
const MAX_BYTES = 4 * 1024 * 1024;

export const OPTIONS: RequestHandler = () => new Response(null, { status: 204, headers });

/** A picture for an essay. */
export const POST: RequestHandler = async ({ request, fetch }) => {
	if (!storageConfigured()) return refuse(501, 'This site does not store pictures yet. Use the address of one instead.');
	if (Number(request.headers.get('content-length')) > MAX_BYTES) return refuse(413, 'That picture is larger than 4 MB.');
	const user = await identify(request, fetch);
	if (!user) return refuse(401, 'Your session expired. Sign in again.');

	const bytes = new Uint8Array(await request.arrayBuffer());
	if (bytes.length > MAX_BYTES) return refuse(413, 'That picture is larger than 4 MB.');
	const kind = sniff(bytes);
	if (!kind) return refuse(415, 'Use a JPEG, PNG, WebP or GIF picture.');

	const key = `images/${user.id}/${crypto.randomUUID()}.${kind.ext}`;
	// Counted first: the count is what limits how much one account can store.
	const counted = await user.rpc<Result<object>>('record_upload', { p_key: key, p_bytes: bytes.length }).catch(() => null);
	if (!counted?.ok) return refuse(counted?.error === 'rate_limited' ? 429 : counted ? 400 : 502, counted?.message ?? 'The picture could not be saved. Try again.');
	try {
		return json({ ok: true, url: await put(key, bytes, kind.type) }, { headers });
	} catch (e) {
		console.error('image upload failed', e);
		await remove(key);
		return refuse(502, 'The picture could not be saved. Try again.');
	}
};
