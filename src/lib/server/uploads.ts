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

export async function identify(request: Request, fetcher: typeof fetch) {
	const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
	if (!token) return null;
	const response = await fetcher(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: supabaseKey, authorization: `Bearer ${token}` } });
	if (!response.ok) return null;
	const user = (await response.json()) as User;
	if (halfway({ user, access_token: token })) return null;
	const { id } = user;
	return id ? { id, rpc: createRpc(fetcher, async () => token) } : null;
}
