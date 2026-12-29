import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { net } from '$lib/offline/net.svelte';
import { halfway } from './credentials';
import { ApiError } from './errors';
import { createRpc, isConfigured, supabaseKey, supabaseUrl, type Rpc } from './rpc';

let client: SupabaseClient | null = null;

/** The browser's one client. Used for auth only; data goes through `rpc`. */
export function getSupabase(): SupabaseClient {
	if (typeof window === 'undefined') throw new Error('getSupabase() is browser-only.');
	if (!isConfigured) throw new ApiError('config');
	client ??= createClient(supabaseUrl, supabaseKey, {
		auth: { storageKey: storageKey(), persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
	});
	return client;
}

/** Where Supabase keeps the session: by the first part of its address, as it does by itself. */
const storageKey = () => `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;

/**
 * The session as this device has it. It has to be renewed every hour, and without a connection Supabase
 * says there is none. There is: whoever was signed in still is, and can read what is kept here.
 */
export function storedSession(): Session | null {
	try {
		const session = JSON.parse(localStorage.getItem(storageKey()) ?? 'null') as Session | null;
		return session?.refresh_token && session.user ? session : null;
	} catch {
		return null;
	}
}

export async function accessToken(): Promise<string | null> {
	if (typeof window === 'undefined' || !isConfigured) return null;
	const { data, error } = await getSupabase().auth.getSession();
	// It could not be renewed, which is not the same as being nobody.
	if (error && !data.session && storedSession()) throw new ApiError('offline', error.message);
	// Until the code has been given they are a visitor, who can still see all that visitors can.
	return halfway(data.session) ? null : (data.session?.access_token ?? null);
}

/** Calls as the signed-in reader. Browser only: `load` functions use `publicRpc`. */
const direct: Rpc = (fn, args) => createRpc(fetch, accessToken)(fn, args);
export const rpc: Rpc = net.between(direct, true);
/** What was done without a connection, now that there is one. */
export const sendWaiting = () => net.send(direct);
