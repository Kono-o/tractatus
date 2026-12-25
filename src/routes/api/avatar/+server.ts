import { json } from '@sveltejs/kit';
import type { MyProfile, Result } from '$lib/api/schema';
import { publicBase, put, remove, storageConfigured } from '$lib/server/r2';
import { headers, identify, refuse, sniff } from '$lib/server/uploads';
import type { RequestHandler } from './$types';

const MAX_BYTES = 2 * 1024 * 1024;

/** The object key behind an avatar address, only if it belongs to this reader. */
function ownKey(url: string | null | undefined, userId: string): string | null {
	const base = `${publicBase()}/`;
	if (!url?.startsWith(base)) return null;
	const key = url.slice(base.length).split('?')[0];
	return new RegExp(`^avatars/${userId}[./][\\w.-]+$`).test(key) ? key : null;
}

export const OPTIONS: RequestHandler = () => new Response(null, { status: 204, headers });

export const POST: RequestHandler = async ({ request, fetch }) => {
	if (!storageConfigured()) return refuse(501, 'Picture uploads are not set up on this site.');
	if (Number(request.headers.get('content-length')) > MAX_BYTES) return refuse(413, 'That picture is larger than 2 MB.');
	const user = await identify(request, fetch);
	if (!user) return refuse(401, 'Your session expired. Sign in again.');

	const bytes = new Uint8Array(await request.arrayBuffer());
	if (bytes.length > MAX_BYTES) return refuse(413, 'That picture is larger than 2 MB.');
	const kind = sniff(bytes);
	if (!kind || kind.ext === 'gif') return refuse(415, 'Use a JPEG, PNG or WebP picture.');

	const before = await user.rpc<MyProfile | null>('my_profile');
	const key = `avatars/${user.id}/${Date.now()}.${kind.ext}`;
	const url = await put(key, bytes, kind.type);
	const saved = await user.rpc<Result<{ avatarUrl: string }>>('save_avatar_url', { p_url: url }).catch(() => null);
	if (!saved?.ok) {
		await remove(key);
		return refuse(saved?.error === 'rate_limited' ? 429 : 502, saved?.message ?? 'The picture could not be saved. Try again.');
	}
	const old = ownKey(before?.avatarUrl, user.id);
	if (old) await remove(old);
	return json({ ok: true, avatarUrl: url }, { headers });
};

export const DELETE: RequestHandler = async ({ request, fetch }) => {
	const user = await identify(request, fetch);
	if (!user) return refuse(401, 'Your session expired. Sign in again.');
	const before = await user.rpc<MyProfile | null>('my_profile');
	if (!before?.avatarUrl) return json({ ok: true, avatarUrl: null }, { headers });
	const saved = await user.rpc<Result<object>>('save_avatar_url', { p_url: null });
	if (!saved.ok) return refuse(saved.error === 'rate_limited' ? 429 : 400, saved.message);
	const old = storageConfigured() && ownKey(before.avatarUrl, user.id);
	if (old) await remove(old);
	return json({ ok: true, avatarUrl: null }, { headers });
};
