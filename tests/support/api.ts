/** What /api/v1 stands on: the database behind the address Supabase would have, and a pretend book catalogue. */
import type { Db } from './db';

export interface CatalogueBook {
	key: string;
	title: string;
	author_name: string[];
	isbn?: string;
	description?: string;
	[more: string]: unknown;
}

export function fetcherFor(db: Db, catalogue: CatalogueBook[], onTrip = () => {}): typeof fetch {
	return (async (input: string | URL, init?: RequestInit) => {
		const url = new URL(String(input));
		const fn = /\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname)?.[1];
		if (fn) {
			onTrip();
			const args = JSON.parse(String(init?.body ?? '{}'));
			for (const name in args) if (args[name] && typeof args[name] === 'object') args[name] = JSON.stringify(args[name]);
			try {
				return Response.json((await db.rpc(null, fn, args)) ?? null);
			} catch (e: any) {
				return Response.json({ code: e.code, message: e.message }, { status: e.code === '42501' ? 403 : 400 });
			}
		}
		if (url.pathname === '/search.json') {
			const q = url.searchParams.get('q')!.toLowerCase();
			const docs = catalogue.filter((d) => q.includes(d.title.toLowerCase()) || q.includes(d.key.toLowerCase()) || (d.isbn && q === `isbn:${d.isbn}`));
			return Response.json({ numFound: docs.length, docs });
		}
		const work = catalogue.find((d) => url.pathname === `${d.key}.json`);
		return work ? Response.json({ title: work.title, description: work.description ?? 'A book.', subjects: work.subjects }) : new Response('', { status: 404 });
	}) as typeof fetch;
}
