import { randomUUID } from 'node:crypto';
import { json } from '@sveltejs/kit';
import type { MyProfile, Result } from '$lib/api/schema';
import { packed, withDye } from '$lib/dye';
import { FACE, dyeAt, dyeOf } from '$lib/server/faces';
import { publicBase, put, remove, storageConfigured } from '$lib/server/r2';
import { headers, identify, readCapped, refuse, sniff } from '$lib/server/uploads';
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

/**
 * `?of=avatars/…`: the colours of a picture that has none in its address, as five in a row. The picture
 * behind a key never changes, so neither does the answer.
 */
export const GET: RequestHandler = async ({ url }) => {
	const anyone = { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' };
	const key = url.searchParams.get('of') ?? '';
	if (!publicBase() || !FACE.test(key)) return json({ c: null }, { status: 404, headers: { ...anyone, 'cache-control': 'public, max-age=3600' } });
	try {
		const dye = await dyeAt(key);
		return json({ c: dye && packed(dye) }, { headers: { ...anyone, 'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable' } });
	} catch {
		return json({ c: null }, { status: 502, headers: { ...anyone, 'cache-control': 'no-store' } });
	}
};

export const POST: RequestHandler = async ({ request, fetch }) => {
	if (!storageConfigured()) return refuse(501, 'Picture uploads are not set up on this site.');
	if (Number(request.headers.get('content-length')) > MAX_BYTES) return refuse(413, 'That picture is larger than 2 MB.');
	const user = await identify(request, fetch);
	if (!user) return refuse(401, 'Your session expired. Sign in again.');

	const bytes = await readCapped(request, MAX_BYTES);
	if (bytes === undefined) return refuse(400, 'The upload was interrupted. Try again.');
	if (!bytes) return refuse(413, 'That picture is larger than 2 MB.');
	const kind = sniff(bytes);
	if (!kind || kind.ext === 'gif') return refuse(415, 'Use a JPEG, PNG or WebP picture.');

	const before = await user.rpc<MyProfile | null>('my_profile').catch(() => null);
	const key = `avatars/${user.id}/${Date.now()}-${randomUUID().slice(0, 8)}.${kind.ext}`;
	// Its colours go with its address, so that whoever has the one has the other.
	let url: string;
	try {
		const dye = dyeOf(Buffer.from(bytes));
		url = withDye(await put(key, bytes, kind.type), dye);
	} catch {
		return refuse(502, 'The picture could not be saved. Try again.');
	}
	const saved = await user.rpc<Result<{ avatarUrl: string }>>('save_avatar_url', { p_url: url }).catch(() => null);
	if (!saved?.ok) {
		// A lost response may mean the database already points to this upload.
		if (saved) await remove(key).catch(() => {});
		return refuse(saved?.error === 'rate_limited' ? 429 : 502, saved?.message ?? 'The picture could not be saved. Try again.');
	}
	const old = ownKey(before?.avatarUrl, user.id);
	if (old && old !== key) await remove(old).catch(() => {});
	return json({ ok: true, avatarUrl: url }, { headers });
};

export const DELETE: RequestHandler = async ({ request, fetch }) => {
	const user = await identify(request, fetch);
	if (!user) return refuse(401, 'Your session expired. Sign in again.');
	const before = await user.rpc<MyProfile | null>('my_profile').catch(() => null);
	if (!before) return refuse(502, 'Your profile could not be loaded. Try again.');
	if (!before.avatarUrl) return json({ ok: true, avatarUrl: null }, { headers });
	const saved = await user.rpc<Result<object>>('save_avatar_url', { p_url: null }).catch(() => null);
	if (!saved?.ok) return refuse(saved?.error === 'rate_limited' ? 429 : saved ? 400 : 502, saved?.message ?? 'The picture could not be removed. Try again.');
	const old = storageConfigured() && ownKey(before.avatarUrl, user.id);
	if (old) await remove(old).catch(() => {});
	return json({ ok: true, avatarUrl: null }, { headers });
};
