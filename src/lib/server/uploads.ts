import type { User } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { halfway } from '$lib/api/credentials';
import { createRpc, supabaseKey, supabaseUrl } from '$lib/api/rpc';

/** The Android shell calls from its own origin. The token is what authorises, not the origin. */
export const headers = {
	'cache-control': 'no-store',
	'access-control-allow-origin': 'https://localhost',
	'access-control-allow-headers': 'authorization, content-type',
	'access-control-allow-methods': 'POST, DELETE',
	vary: 'origin'
};
export const refuse = (status: number, message: string) => json({ ok: false, message }, { status, headers });

/** What the bytes are, whatever the request claims. */
export function sniff(b: Uint8Array): { type: string; ext: string } | null {
	const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
	if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: 'image/jpeg', ext: 'jpg' };
	if (b[0] === 0x89 && ascii(1, 4) === 'PNG') return { type: 'image/png', ext: 'png' };
	if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { type: 'image/webp', ext: 'webp' };
	if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return { type: 'image/gif', ext: 'gif' };
	return null;
}

/** Null means oversized, undefined means interrupted. Never return a partial body. */
export async function readCapped(request: Request, limit: number): Promise<Uint8Array<ArrayBuffer> | null | undefined> {
	if (!request.body) return new Uint8Array();
	if (request.body.locked || request.bodyUsed) return undefined;
	const reader = request.body.getReader();
	// Retaining every incoming chunk can cost far more than the limit for fragmented bodies.
	let bytes = new Uint8Array(0);
	let total = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) return bytes.subarray(0, total);
			const next = total + value.byteLength;
			if (next > limit) {
				void reader.cancel().catch(() => {});
				return null;
			}
			if (next > bytes.length) {
				const grown = new Uint8Array(Math.min(limit, Math.max(next, bytes.length * 2, 4096)));
				grown.set(bytes);
				bytes = grown;
			}
			bytes.set(value, total);
			total = next;
		}
	} catch {
		return undefined;
	} finally {
		reader.releaseLock();
	}
}

export async function identify(request: Request, fetcher: typeof fetch) {
	const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
	if (!token) return null;
	const response = await fetcher(`${supabaseUrl}/auth/v1/user`, {
		headers: { apikey: supabaseKey, authorization: `Bearer ${token}` },
		signal: AbortSignal.timeout(8000)
	}).catch(() => null);
	if (!response?.ok) return null;
	const user = (await response.json().catch(() => null)) as User | null;
	if (!user || typeof user !== 'object' || typeof user.id !== 'string' || !user.id.trim()) return null;
	if (user.factors != null && (!Array.isArray(user.factors) || user.factors.some((factor) => !factor || typeof factor !== 'object'))) return null;
	if (halfway({ user, access_token: token })) return null;
	const { id } = user;
	return { id, rpc: createRpc(fetcher, async () => token) };
}
