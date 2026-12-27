import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { halfway } from './credentials';
import { ApiError } from './errors';
import { createRpc, isConfigured, supabaseKey, supabaseUrl, type Rpc } from './rpc';

let client: SupabaseClient | null = null;

/** The browser's one client. Used for auth only; data goes through `rpc`. */
export function getSupabase(): SupabaseClient {
	if (typeof window === 'undefined') throw new Error('getSupabase() is browser-only.');
	if (!isConfigured) throw new ApiError('config');
	client ??= createClient(supabaseUrl, supabaseKey, {
		auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
	});
	return client;
}

export async function accessToken(): Promise<string | null> {
	if (typeof window === 'undefined' || !isConfigured) return null;
	const { data } = await getSupabase().auth.getSession();
	// Until the code has been given they are a visitor, who can still see all that visitors can.
	return halfway(data.session) ? null : (data.session?.access_token ?? null);
}

/** Calls as the signed-in reader. Browser only: `load` functions use `publicRpc`. */
export const rpc: Rpc = (fn, args) => createRpc(fetch, accessToken)(fn, args);
