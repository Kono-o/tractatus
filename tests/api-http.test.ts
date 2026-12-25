/** /api/v1 as a program sees it: real handlers, real Postgres, a pretend book catalogue. */
import { unzipSync } from 'fflate';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ENDPOINTS, exampleUrl, sample } from '../src/lib/api/v1';
import { handle } from '../src/lib/server/api';
import { fromMarkdown } from '../src/lib/server/api/request';
import { createDb, type Db } from './support/db';

const ORIGIN = 'https://tractatus.test';
const CATALOGUE = [
	{ key: '/works/OL893415W', title: 'Dune', author_name: ['Frank Herbert'], author_key: ['OL79034A'], cover_i: 11481354, first_publish_year: 1965, edition_count: 5 },
	{ key: '/works/OL66534W', title: 'Emma', author_name: ['Jane Austen'], cover_i: 9278312, first_publish_year: 1815, edition_count: 5 },
	{ key: '/works/OL66560W', title: 'Persuasion', author_name: ['Jane Austen'], first_publish_year: 1817, edition_count: 5 }
];
vi.mock('$env/static/public', () => ({ PUBLIC_SUPABASE_URL: 'https://db.test', PUBLIC_SUPABASE_ANON_KEY: 'anon' }));
let db: Db;
let key: string;
let readOnly: string;
let trips = 0;

const fetcher = (async (input: string | URL, init?: RequestInit) => {
	const url = new URL(String(input));
	const fn = /\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname)?.[1];
	if (fn) {
		trips++;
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
		const docs = CATALOGUE.filter((d) => q.includes(d.title.toLowerCase()) || q.includes(d.key.toLowerCase()) || (q === 'isbn:9780141439587' && d.title === 'Emma'));
		return Response.json({ numFound: docs.length, docs });
	}
	const work = CATALOGUE.find((d) => url.pathname === `${d.key}.json`);
	return work ? Response.json({ title: work.title, description: 'A book.' }) : new Response('', { status: 404 });
}) as typeof fetch;

async function raw(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
	const request = new Request(`${ORIGIN}/api/v1${path}`, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
	return handle(request, new URL(request.url), fetcher);
}
async function api(method: string, path: string, body?: unknown, by: string | null = key) {
	const response = await raw(method, path, body, by ? { authorization: `Bearer ${by}` } : {});
	return { status: response.status, body: await response.json() };
}

beforeAll(async () => {
	db = await createDb();
	const [ada, bertrand] = [await db.user('ada'), await db.user('bertrand')];
	key = (await db.rpc(ada, 'create_api_key', { p_name: 'script', p_write: true })).key;
	readOnly = (await db.rpc(ada, 'create_api_key', { p_name: 'sheet' })).key;
	await db.rpc(bertrand, 'save_essay', { p_id: null, p_title: 'On denoting', p_content: 'The present king of France.', p_is_public: true });
}, 60_000);

describe('logging a book', () => {
	it('takes a title and works out the rest', async () => {
		const made = await api('POST', '/me/diary', { book: 'Dune', rating: 4.5 });
		expect(made.status).toBe(201);
		expect(made.body).toMatchObject({ bookId: 'OL893415W', title: 'Dune', bookAuthor: 'Frank Herbert', rating: 4.5, coverUrl: expect.stringContaining('11481354'), url: `${ORIGIN}/@ada/book/OL893415W` });
		expect(made.body.endDate).toBe(new Date().toISOString().slice(0, 10));
		expect(made.body).not.toHaveProperty('ok');
	});

	it('changes what is sent and leaves the rest', async () => {
		const again = await api('POST', '/me/diary', { book: 'dune', review: 'Sand.' });
		expect(again).toMatchObject({ status: 200, body: { rating: 4.5, review: 'Sand.' } });
		expect((await api('PATCH', '/me/diary/Dune', { liked: true })).body).toMatchObject({ rating: 4.5, review: 'Sand.', liked: true });
		expect((await api('PATCH', '/me/diary/OL893415W', { review: null })).body).toMatchObject({ rating: 4.5, review: null, liked: true });
		expect((await api('GET', '/me/diary/dune')).body.rating).toBe(4.5);
	});

	it('takes a form, an ISBN and a page number', async () => {
		const response = await raw('POST', '/me/diary', 'book=9780141439587&page=40&pageCount=474', { 'x-api-key': key, 'content-type': 'application/x-www-form-urlencoded' });
		expect(await response.json()).toMatchObject({ title: 'Emma', page: 40, pageCount: 474, endDate: null });
		expect((await api('PATCH', '/me/diary/Emma', { startDate: 'yesterday', endDate: 'yesterday' })).body.endDate).toBe(new Date(Date.now() - 86_400_000).toISOString().slice(0, 10));
		expect((await api('PATCH', '/me/diary/Emma', { status: 'reading' })).body.endDate).toBeNull();
	});

	it('says what was wrong in words', async () => {
		for (const [body, field, message] of [
			[{ book: 'Dune', raiting: 4 }, 'raiting', /Did you mean rating\?/],
			[{ rating: 4 }, 'book', /book is missing/],
			[{ book: 'Dune', rating: 4.2 }, 'rating', /half-star/],
			[{ book: 'Dune', endDate: 'soon' }, 'endDate', /2026-04-23/],
			[{ book: 'Dune', liked: 'maybe' }, 'liked', /true or false/]
		] as const) {
			const { status, body: answer } = await api('POST', '/me/diary', body);
			expect([status, answer.error.code, answer.error.field]).toEqual([422, 'validation', field]);
			expect(answer.error.message).toMatch(message);
		}
		expect((await api('POST', '/me/diary', { book: 'Zzyzx' })).body.error).toMatchObject({ code: 'not_found', field: 'book' });
		expect((await api('POST', '/me/diary', '{"book": Dune}')).body.error.message).toMatch(/not valid JSON/);
		expect((await api('GET', '/me/diary/Ulysses')).status).toBe(404);
	});

	it('pages, filters, picks fields, and becomes a spreadsheet', async () => {
		await api('POST', '/me/diary', { book: 'Persuasion', rating: 5, endDate: '2025-02-03' });
		const first = (await api('GET', '/me/diary?limit=2&sort=title&order=asc')).body;
		expect(first).toMatchObject({ total: 3, hasMore: true, nextCursor: '2' });
		const last = (await api('GET', `/me/diary?limit=2&sort=title&order=asc&cursor=${first.nextCursor}`)).body;
		expect(last).toMatchObject({ hasMore: false, nextCursor: null });
		expect([...first.items, ...last.items].map((l: any) => l.title)).toEqual(['Dune', 'Emma', 'Persuasion']);
		expect((await api('GET', '/me/diary?year=2025&fields=title,rating')).body.items).toEqual([{ title: 'Persuasion', rating: 5 }]);
		expect((await api('GET', '/me/diary?fields=titel')).body.error.message).toMatch(/There is no titel/);

		const sheet = await raw('GET', `/me/diary.csv?year=2025&key=${readOnly}`);
		expect(sheet.headers.get('content-type')).toContain('text/csv');
		const [header, row] = (await sheet.text()).replace('\uFEFF', '').split('\r\n');
		expect(header.split(',')).toEqual(expect.arrayContaining(['title', 'bookAuthor', 'rating']));
		expect(row).toContain('Persuasion');
	});
});

describe('keys', () => {
	it('are asked for, and told apart', async () => {
		expect(await api('GET', '/me', undefined, null)).toMatchObject({ status: 401, body: { error: { code: 'unauthenticated', message: expect.stringContaining('/settings#keys') } } });
		expect((await api('GET', '/me', undefined, 'hunter2')).body.error.message).toMatch(/starts with trt_/);
		expect((await api('GET', '/me', undefined, 'trt_nope')).status).toBe(401);
		expect(await api('POST', '/me/shelf', { book: 'Dune' }, readOnly)).toMatchObject({ status: 403, body: { error: { code: 'forbidden' } } });
	});

	it('that can write stay out of addresses', async () => {
		expect((await raw('GET', `/me?key=${key}`)).status).toBe(403);
		expect((await raw('POST', `/me/shelf?key=${readOnly}`, { book: 'Dune' })).status).toBe(403);
		expect((await raw('GET', `/me?key=${readOnly}`)).status).toBe(200);
	});

	it('are not needed for what anyone can see', async () => {
		expect((await api('GET', '/users/@Bertrand', undefined, null)).body).toMatchObject({ username: 'bertrand', essayCount: 1, url: `${ORIGIN}/@bertrand` });
		expect((await api('GET', '/users/bertrand/essays/on-denoting', undefined, null)).body).toMatchObject({ content: 'The present king of France.', url: `${ORIGIN}/@bertrand/on-denoting` });
		expect((await api('GET', '/users/nobody', undefined, null)).status).toBe(404);
		expect((await api('GET', '/users/nobody/diary', undefined, null)).status).toBe(404);
		expect((await api('GET', '/books/Dune', undefined, null)).body).toMatchObject({ title: 'Dune', year: 1965, readers: { ratings: 1 } });
		expect((await api('GET', '/books?q=emma', undefined, null)).body.items[0]).toMatchObject({ bookId: 'OL66534W', url: `${ORIGIN}/book/OL66534W` });
	});
});

describe('essays', () => {
	let id: string;
	it('go from a file to a page', async () => {
		const file = '---\ntitle: "On \\"silence\\""\ntags: [Language, Logic]\npublished: true\nlayout: post\n---\n\n# Opening\n\nWhereof.\n';
		const response = await raw('POST', '/me/essays', file, { authorization: `Bearer ${key}`, 'content-type': 'text/markdown' });
		const essay = await response.json();
		expect([response.status, essay.title, essay.slug, essay.tags, essay.isPublic]).toEqual([201, 'On "silence"', 'on-silence', ['language', 'logic'], true]);
		expect(essay.url).toBe(`${ORIGIN}/@ada/on-silence`);
		id = essay.id;
		const back = await (await raw('GET', '/me/essays/on-silence.md', undefined, { authorization: `Bearer ${key}` })).text();
		expect(fromMarkdown(back)).toMatchObject({ title: 'On "silence"', tags: ['language', 'logic'], isPublic: 'true', content: '# Opening\n\nWhereof.' });
	});

	it('grow, and keep what they were', async () => {
		await api('PATCH', `/me/essays/${id}`, { append: 'Thereof.' });
		expect((await api('GET', '/me/essays/on-silence')).body).toMatchObject({ content: '# Opening\n\nWhereof.\n\nThereof.', tags: ['language', 'logic'] });
		const { items: [version] } = (await api('GET', `/me/essays/${id}/versions`)).body;
		expect((await api('GET', `/me/essays/${id}/versions/${version.id}`)).body.content).toBe('# Opening\n\nWhereof.');
		expect((await api('PATCH', `/me/essays/${id}`, { summary: 'Short.' })).body).toMatchObject({ summary: 'Short.', tags: ['language', 'logic'] });
	});

	it('do not overwrite a newer text', async () => {
		const stale = await api('PATCH', `/me/essays/${id}`, { content: 'Mine', rev: 0 });
		expect(stale).toMatchObject({ status: 409, body: { error: { code: 'conflict', current: { title: 'On "silence"', rev: expect.any(Number) } } } });
	});

	it('are drafts unless told otherwise, and are not made twice', async () => {
		const chosen = crypto.randomUUID();
		for (let i = 0; i < 2; i++) expect((await api('POST', '/me/essays', { title: 'Twice', content: 'x', id: chosen })).body).toMatchObject({ id: chosen, isPublic: false, url: `${ORIGIN}/write/${chosen}` });
		expect((await api('GET', '/me/essays?status=draft')).body.total).toBe(1);
		expect((await api('DELETE', '/me/essays/twice')).body).toMatchObject({ deleted: true, id: chosen });
		expect((await api('DELETE', '/me/essays/twice')).status).toBe(404);
	});
});

describe('the rest of an account', () => {
	it('keeps a shelf and lists', async () => {
		expect((await api('POST', '/me/shelf', { book: 'Dune' })).status).toBe(201);
		expect((await api('POST', '/me/shelf', { book: 'Dune' })).status).toBe(200);
		expect((await api('GET', '/me/shelf')).body).toMatchObject({ total: 1, items: [{ title: 'Dune', coverUrl: expect.any(String) }] });
		expect((await api('DELETE', '/me/shelf/dune')).body).toMatchObject({ deleted: true });
		expect((await api('DELETE', '/me/shelf/dune')).status).toBe(404);

		const list = await api('POST', '/me/lists', { title: 'Deserts', books: ['Dune', { book: 'Emma', note: 'No sand.' }] });
		expect(list).toMatchObject({ status: 201, body: { slug: 'deserts', url: `${ORIGIN}/@ada/list/deserts`, books: [{ title: 'Dune' }, { title: 'Emma', note: 'No sand.' }] } });
		expect((await api('PATCH', '/me/lists/deserts', { ranked: true })).body).toMatchObject({ ranked: true, title: 'Deserts', bookCount: 2 });
		expect((await api('PATCH', '/me/lists/deserts', { books: ['Emma'] })).body.books).toMatchObject([{ note: 'No sand.' }]);
		expect((await api('PUT', '/me/lists/deserts/books/Persuasion')).body.bookCount).toBe(2);
		expect((await api('DELETE', '/me/lists/deserts/books/emma')).body.books).toMatchObject([{ title: 'Persuasion' }]);
		expect((await api('DELETE', '/me/lists/deserts')).body.deleted).toBe(true);
	});

	it('has a profile, a goal, numbers and company', async () => {
		expect((await api('PATCH', '/me', { bio: 'Reads.', favorites: ['Emma'] })).body).toMatchObject({ bio: 'Reads.', favorites: [{ title: 'Emma' }] });
		expect((await api('PATCH', '/me', { link: 'example.com' })).body).toMatchObject({ bio: 'Reads.', link: 'https://example.com', favorites: [{ title: 'Emma' }] });
		expect((await api('PUT', '/me/goals/2025', { goal: 12 })).body).toEqual({ 2025: 12 });
		expect((await api('GET', '/me/stats?year=2025')).body).toMatchObject({ finished: 1, goal: 12 });
		expect((await api('DELETE', '/me/goals/2025')).body).toEqual({});
		expect((await api('PUT', '/me/following/bertrand')).body.following).toBe(true);
		const [post] = (await api('GET', '/me/feed')).body.items;
		expect(post).toMatchObject({ kind: 'essay', title: 'On denoting' });
		expect((await api('PUT', `/essays/${post.id}/like`)).body).toEqual({ liked: true, likeCount: 1 });
		expect((await api('POST', `/essays/${post.id}/comments`, { body: 'Is he bald?' })).status).toBe(201);
		expect((await api('GET', `/essays/${post.id}/comments`, undefined, null)).body).toMatchObject({ total: 1, likeCount: 1, items: [{ body: 'Is he bald?' }] });
		await api('PUT', `/me/saved/${post.id}`);
		expect((await api('GET', '/me/saved')).body.items).toHaveLength(1);
		trips = 0;
		expect((await api('GET', '/me')).body).toMatchObject({ username: 'ada', bio: 'Reads.', goals: {}, unread: 0 });
		expect(trips).toBe(1);
	});

	it('brings books in and says which it could not find', async () => {
		const { body } = await api('POST', '/me/import', { items: [{ book: 'Zzyzx', status: 'read' }, { book: 'Emma', status: 'read' }, { bookId: 'OL5W', title: 'New', status: 'want' }] });
		expect(body).toMatchObject({ diary: 0, shelf: 1, skipped: 1, missing: [{ item: 0 }] });
		expect((await api('POST', '/me/import', { items: [{ book: 'Emma' }] })).body.error.message).toMatch(/items\[0\]\.status/);
	});

	it('reports what changed, and nothing twice', async () => {
		const first = (await api('GET', '/me/changes?since=2020-01-01')).body;
		expect(first).toMatchObject({ hasMore: false, diary: expect.any(Array), notifications: [] });
		expect(first.diary).toHaveLength(3);
		const again = (await api('GET', `/me/changes?since=${first.next}`)).body;
		expect([again.diary, again.essays, again.shelf, again.lists]).toEqual([[], [], [], []]);
		await api('PATCH', '/me/diary/Dune', { rating: 5 });
		expect((await api('GET', `/me/changes?since=${first.next}`)).body.diary).toMatchObject([{ title: 'Dune', rating: 5 }]);
	});

	it('leaves in a zip', async () => {
		const response = await raw('GET', `/me/export.zip?key=${readOnly}`);
		expect(response.headers.get('content-disposition')).toMatch(/tractatus-.*\.zip/);
		expect(Object.keys(unzipSync(new Uint8Array(await response.arrayBuffer())))).toEqual(expect.arrayContaining(['everything.json', 'diary.csv', 'shelf.csv', 'essays/on-silence.md']));
	});
});

describe('manners', () => {
	it('runs a batch in order, and lets one fail', async () => {
		const { results } = (await api('POST', '/batch', { requests: [{ method: 'POST', path: '/me/shelf', body: { book: 'Dune' } }, { path: '/me/shelf?q=dune' }, { path: '/me/nothing' }, { path: '/../../settings' }, { method: 'POST', path: '/batch', body: { requests: [{ path: '/me' }] } }] })).body;
		expect(results.map((r: any) => r.status)).toEqual([201, 200, 404, 404, 422]);
		expect(results[1].body.items).toMatchObject([{ title: 'Dune', url: `${ORIGIN}/book/OL893415W` }]);
	});

	it('answers with 304 when nothing changed', async () => {
		const headers = { authorization: `Bearer ${key}` };
		const first = await raw('GET', '/me/stats', undefined, headers);
		expect(first.headers.get('cache-control')).toContain('private');
		const again = await raw('GET', '/me/stats', undefined, { ...headers, 'if-none-match': first.headers.get('etag')! });
		expect([again.status, await again.text()]).toEqual([304, '']);
		expect((await raw('GET', '/tags')).headers.get('cache-control')).toContain('s-maxage');
	});

	it('works from any page, and points the way', async () => {
		const preflight = await raw('OPTIONS', '/me/diary');
		expect([preflight.status, preflight.headers.get('access-control-allow-origin')]).toEqual([204, '*']);
		expect((await api('GET', '/me/dairy')).body.error.message).toBe('There is nothing at /me/dairy. Did you mean /me/diary?');
		const wrong = await raw('DELETE', '/me/diary');
		expect([wrong.status, wrong.headers.get('allow')]).toEqual([405, 'GET, POST']);
		expect((await raw('GET', '/tags.csv')).status).toBe(406);
		expect((await api('GET', '', undefined, null)).body.endpoints).toHaveLength(Object.keys(ENDPOINTS).length);
	});

	it('describes itself for other tools', async () => {
		const spec = (await api('GET', '/openapi.json', undefined, null)).body;
		const ids = Object.values(spec.paths).flatMap((path: any) => Object.values(path).map((e: any) => e.operationId));
		expect(ids.sort()).toEqual(Object.keys(ENDPOINTS).sort());
		for (const [path, methods] of Object.entries<any>(spec.paths)) {
			for (const e of Object.values<any>(methods)) expect(e.parameters.filter((p: any) => p.in === 'path').map((p: any) => `{${p.name}}`)).toEqual(path.match(/\{\w+\}/g) ?? []);
		}
	});

	it('shows examples that are real addresses', () => {
		for (const e of Object.values(ENDPOINTS)) expect(exampleUrl(ORIGIN, e)).not.toMatch(/[{}]/);
		const { createList: e } = ENDPOINTS;
		expect(sample('Python', e, 'https://x.test', 'k')).toContain('json={"title": "Short and strange"');
		expect(sample('curl', { method: 'POST', example: { a: "it's" } }, 'https://x.test', null)).toBe(`curl "https://x.test" \\\n  -d '{"a":"it'\\''s"}'`);
	});
});
