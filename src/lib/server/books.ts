import { json } from '@sveltejs/kit';
import { BookError } from '$lib/api/books';

/** The catalogue's failures become ours, and are never cached. */
export async function bookProxy(run: () => Promise<Response>): Promise<Response> {
	try {
		return await run();
	} catch (e) {
		if (!(e instanceof BookError)) throw e;
		return json({ message: e.message }, { status: e.kind === 'notFound' ? 404 : 502, headers: { 'cache-control': 'no-store' } });
	}
}
