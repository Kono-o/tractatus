import { PUBLIC_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_URL } from '$env/static/public';
import { net } from '$lib/offline/net.svelte';
import { ApiError, classify } from './errors';

export const supabaseUrl = PUBLIC_SUPABASE_URL.trim().replace(/\/+$/, '');
export const supabaseKey = PUBLIC_SUPABASE_ANON_KEY.trim();
net.server = supabaseUrl;
export const isConfigured = supabaseUrl !== '' && supabaseKey !== '';

/** One call to one Postgres function. */
export type Rpc = <T>(fn: string, args?: Record<string, unknown>) => Promise<T>;

const TIMEOUT_MS = 15_000;

export function createRpc(fetcher: typeof fetch, token?: () => Promise<string | null>): Rpc {
	return async <T>(fn: string, args: Record<string, unknown> = {}): Promise<T> => {
		if (!isConfigured) throw new ApiError('config');

		const bearer = await token?.();
		let response: Response;
		let text: string;
		try {
			response = await fetcher(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
				method: 'POST',
				headers: {
					apikey: supabaseKey,
					'content-type': 'application/json',
					...(bearer ? { authorization: `Bearer ${bearer}` } : {})
				},
				body: JSON.stringify(args),
				signal: AbortSignal.timeout(TIMEOUT_MS)
			});
			// The connection may break after headers arrive, while the body is still streaming.
			text = await response.text();
		} catch (error) {
			const timedOut = error instanceof DOMException && error.name === 'TimeoutError';
			throw new ApiError(timedOut ? 'server' : 'offline', String(error));
		}

		let body: any = null;
		try {
			body = text ? JSON.parse(text) : null;
		} catch {
			throw new ApiError(classify(response.status), `${fn}: unreadable response`, response.status);
		}
		if (!response.ok) {
			throw new ApiError(classify(response.status, body?.code), String(body?.message ?? response.statusText), response.status);
		}
		return body as T;
	};
}

/**
 * For `load` functions. Always anonymous: a server render has no session (it lives in the
 * browser), and a page that is the same for everyone can be cached for everyone. Passing
 * SvelteKit's `fetch` inlines the response, so hydration does not ask twice. In the browser the
 * answers are kept, for when there is no connection.
 */
export const publicRpc = (fetcher: typeof fetch): Rpc => (typeof window === 'undefined' ? createRpc(fetcher) : net.between(createRpc(fetcher), false));
