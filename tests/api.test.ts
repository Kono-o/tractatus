/** The keys and the dispatcher of 0013, on real Postgres. */
import { beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './support/db';

let db: Db;
let ada: string;
let bertrand: string;
let write: string;
let read: string;

const call = (key: string, ...calls: [string, Record<string, unknown>?][]) =>
	db.rpc(null, 'api_call', { p_key: key, p_calls: JSON.stringify(calls.map(([fn, args]) => ({ fn, args }))) });
const one = async (key: string, fn: string, args?: Record<string, unknown>) => (await call(key, [fn, args])).results[0];
const book = { p_id: null, p_book_id: 'OL893415W', p_title: 'Dune', p_author: 'Frank Herbert', p_cover_url: null, p_rating: 4.5, p_liked: true, p_reread: false, p_review: 'Sand.', p_start_date: '2026-01-02', p_end_date: '2026-01-20' };

beforeAll(async () => {
	db = await createDb();
	[ada, bertrand] = [await db.user('ada'), await db.user('bertrand')];
	write = (await db.rpc(ada, 'create_api_key', { p_name: ' My  script ', p_write: true })).key;
	read = (await db.rpc(ada, 'create_api_key', { p_name: 'Sheet' })).key;
}, 60_000);

describe('keys', () => {
	it('are shown once, and only their hash is kept', async () => {
		expect(write).toMatch(/^trt_[0-9a-f]{48}$/);
		const listed = await db.rpc(ada, 'list_api_keys');
		expect(listed.map((k: any) => [k.name, k.canWrite])).toEqual(expect.arrayContaining([['My script', true], ['Sheet', false]]));
		expect(JSON.stringify(listed)).not.toContain(write);
		const { rows } = await db.pg.query(`select * from api_keys`);
		expect(JSON.stringify(rows)).not.toContain(write);
	});

	it('belong to one reader', async () => {
		const [key] = await db.rpc(ada, 'list_api_keys');
		expect(await db.rpc(bertrand, 'list_api_keys')).toEqual([]);
		expect(await db.rpc(bertrand, 'delete_api_key', { p_id: key.id })).toMatchObject({ ok: false, error: 'not_found' });
	});

	it('need a name, and there can only be so many', async () => {
		expect(await db.rpc(bertrand, 'create_api_key', { p_name: ' ' })).toMatchObject({ error: 'validation', field: 'name' });
		expect(await db.rpc(bertrand, 'create_api_key', { p_name: 'x', p_days: 0 })).toMatchObject({ error: 'validation', field: 'days' });
		await expect(db.rpc(null, 'create_api_key', { p_name: 'x' })).rejects.toThrow(/permission denied/);
	});

	it('stop working when deleted or expired', async () => {
		const gone = await db.rpc(ada, 'create_api_key', { p_name: 'gone' });
		expect((await call(gone.key, ['my_profile'])).ok).toBe(true);
		await db.rpc(ada, 'delete_api_key', { p_id: gone.id });
		expect(await call(gone.key, ['my_profile'])).toMatchObject({ ok: false, error: 'unauthenticated' });

		const old = await db.rpc(ada, 'create_api_key', { p_name: 'old', p_days: 1 });
		await db.pg.query(`update api_keys set expires_at = now() - interval '1 second' where id = $1`, [old.id]);
		expect(await call(old.key, ['my_profile'])).toMatchObject({ ok: false, error: 'unauthenticated', message: expect.stringContaining('expired') });
		for (const id of [old.id]) await db.rpc(ada, 'delete_api_key', { p_id: id });
		for (const junk of ['', 'trt_', write.slice(0, -1)]) expect((await call(junk, ['my_profile'])).error).toBe('unauthenticated');
	});

	it('remember when they were used', async () => {
		await call(write, ['my_profile']);
		const listed = await db.rpc(ada, 'list_api_keys');
		expect(listed.find((k: any) => k.canWrite).lastUsedAt).toBeTruthy();
	});
});

describe('calls', () => {
	it('run as the owner of the key, one after another', async () => {
		const { username, canWrite, results } = await call(write, ['save_reading_log', book], ['my_diary', {}], ['public_profile', { p_username: '@me' }]);
		expect([username, canWrite]).toEqual(['ada', true]);
		expect(results[0]).toMatchObject({ ok: true, title: 'Dune', rating: 4.5 });
		expect(results[1]).toMatchObject({ total: 1, items: [{ bookId: 'OL893415W', review: 'Sand.', likeCount: 0 }] });
		expect(results[2]).toMatchObject({ username: 'ada', logCount: 1 });
		const { rows } = await db.pg.query(`select user_id from reading_logs`);
		expect(rows).toEqual([{ user_id: ada }]);
	});

	it('see drafts of the owner and of nobody else', async () => {
		await db.rpc(ada, 'save_essay', { p_id: null, p_title: 'Hidden', p_content: 'x' });
		const theirs = (await db.rpc(bertrand, 'create_api_key', { p_name: 'b' })).key;
		expect((await one(read, 'list_essays', { p_username: '@me', p_include_drafts: true })).items).toHaveLength(1);
		expect((await one(theirs, 'list_essays', { p_username: 'ada', p_include_drafts: true })).items).toEqual([]);
		expect(await one(theirs, 'get_essay', { p_username: 'ada', p_slug: 'hidden' })).toBeNull();
	});

	it('are refused whole when a reading key tries to write', async () => {
		expect(await call(read, ['my_diary'], ['set_reading_goal', { p_year: 2026, p_goal: 5 }])).toMatchObject({ ok: false, error: 'forbidden' });
		expect((await db.rpc(ada, 'my_social')).goals).toEqual({});
	});

	it('cannot reach anything that would lose the account', async () => {
		for (const fn of ['delete_own_account', 'create_recovery_code', 'rename_username', 'create_api_key', 'list_api_keys', 'delete_api_key', 'api_open', 'api_call', 'consume_bucket', 'nonsense'])
			await expect(call(write, ['my_profile'], [fn])).rejects.toThrow('no such call');
		await expect(call(write)).rejects.toThrow('between 1 and 20');
		await expect(db.rpc(ada, 'api_key_json', {})).rejects.toThrow();
	});

	it('name only functions that exist, each granted to a signed-in reader', async () => {
		const { rows } = await db.pg.query<{ prosrc: string }>(`select prosrc from pg_proc where proname = 'api_call'`);
		const names = [...rows[0].prosrc.matchAll(/'([a-z]+(?:_[a-z]+)+)'/g)].map((m) => m[1]).filter((n) => n !== 'p_username');
		expect(names.length).toBeGreaterThan(50);
		for (const name of names) {
			const { rows } = await db.pg.query<{ ok: boolean }>(`select has_function_privilege('authenticated', oid, 'execute') as ok from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [name]);
			expect([name, rows.map((r) => r.ok)]).toEqual([name, [true]]);
		}
	});

	it('take lists, objects, nulls and hostile text as plain values', async () => {
		const [essay] = (await one(write, 'my_essays', { p_essay: 'hidden' })).items;
		const evil = `'); drop table essays; --`;
		expect(await one(write, 'save_essay_details', { p_id: essay.id, p_tags: ['Logic', evil], p_summary: evil, 'p_x => 1); --': 1 })).toMatchObject({ ok: true, tags: ['logic', 'drop-table-essays'], summary: evil });
		expect(await one(write, 'save_profile', { p_bio: 'Hi', p_link: null, p_favorites: null })).toMatchObject({ ok: true, bio: 'Hi', link: null, favorites: [] });
	});

	it('are limited per key', async () => {
		const { key, id } = await db.rpc(ada, 'create_api_key', { p_name: 'busy' });
		await call(key, ['my_profile']);
		await db.pg.query(`update rate_buckets set hits = 300 where bucket = 'api' and bucket_key = $1`, [id]);
		expect(await call(key, ['my_profile'])).toMatchObject({ ok: false, error: 'rate_limited' });
		expect((await call(read, ['my_profile'])).ok).toBe(true);
	});
});

describe('reads a program needs', () => {
	beforeAll(async () => {
		const log = (id: string, title: string, extra: object) => db.rpc(ada, 'save_reading_log', { ...book, p_book_id: id, p_title: title, p_rating: null, p_liked: null, p_review: '', ...extra });
		await log('OL1W', 'Emma', { p_rating: 3, p_start_date: '2025-03-01', p_end_date: '2025-03-04', p_author: 'Jane Austen' });
		await log('OL2W', 'Persuasion', { p_rating: 5, p_start_date: '2026-02-01', p_end_date: '2026-02-04', p_author: 'Jane Austen', p_page_count: 250 });
		await log('OL3W', 'Ulysses', { p_start_date: '2026-03-01', p_end_date: null, p_author: 'James Joyce', p_page: 9 });
	});
	const titles = async (args: object) => (await db.rpc(ada, 'my_diary', args as any)).items.map((l: any) => l.title);

	it('filters and sorts the diary', async () => {
		expect(await titles({})).toEqual(['Ulysses', 'Persuasion', 'Dune', 'Emma']);
		expect(await titles({ p_status: 'reading' })).toEqual(['Ulysses']);
		expect(await titles({ p_status: 'read', p_year: 2026 })).toEqual(['Persuasion', 'Dune']);
		expect(await titles({ p_min_rating: 4.5, p_sort: 'rating' })).toEqual(['Persuasion', 'Dune']);
		expect(await titles({ p_sort: 'title', p_ascending: true })).toEqual(['Dune', 'Emma', 'Persuasion', 'Ulysses']);
		expect(await titles({ p_query: 'austen', p_sort: 'rating', p_ascending: true })).toEqual(['Emma', 'Persuasion']);
		expect(await titles({ p_reviewed: true })).toEqual(['Dune']);
		expect(await titles({ p_liked: true })).toEqual(['Dune']);
		expect(await titles({ p_since: new Date(Date.now() + 60_000).toISOString() })).toEqual([]);
		// Logged within the same second, and still one after another.
		expect(await titles({ p_sort: 'added', p_ascending: true })).toEqual(['Dune', 'Emma', 'Persuasion', 'Ulysses']);
		expect(await titles({ p_sort: 'updated' })).toEqual(['Ulysses', 'Persuasion', 'Emma', 'Dune']);
		expect(await titles({ p_limit: 2, p_offset: 1 })).toEqual(['Persuasion', 'Dune']);
		expect((await db.rpc(ada, 'my_diary', { p_limit: 1 })).total).toBe(4);
		const [dune] = (await db.rpc(ada, 'my_diary', { p_book: '/works/OL893415W' })).items;
		expect(await titles({ p_book: dune.id })).toEqual(['Dune']);
		expect(await titles({ p_book: 'OL999W' })).toEqual([]);
		expect((await db.rpc(bertrand, 'my_diary')).total).toBe(0);
	});

	it('finds essays by id, slug, state and tag', async () => {
		const get = (args: object) => db.rpc(ada, 'my_essays', args as any);
		const { items: [hidden], total } = await get({ p_essay: 'hidden' });
		expect([total, hidden.title, 'content' in hidden]).toEqual([1, 'Hidden', false]);
		expect((await get({ p_essay: hidden.id, p_content: true })).items[0].content).toBe('x');
		expect((await get({ p_status: 'published' })).total).toBe(0);
		expect((await get({ p_status: 'draft', p_tag: 'Logic' })).total).toBe(1);
		expect((await get({ p_tag: 'nope' })).total).toBe(0);
	});

	it('adds the numbers up', async () => {
		await db.rpc(ada, 'set_reading_goal', { p_year: 2026, p_goal: 12 });
		const year = await db.rpc(ada, 'my_stats', { p_year: 2026 });
		expect(year).toMatchObject({ year: 2026, finished: 2, reading: 1, pages: 250, reviews: 1, liked: 1, averageRating: 4.75, goal: 12, years: { 2026: 2 } });
		expect(year.months).toEqual([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
		expect(year.ratings['4.5']).toBe(1);
		const ever = await db.rpc(ada, 'my_stats');
		expect(ever).toMatchObject({ year: null, finished: 3, goal: null, topAuthors: [{ author: 'Jane Austen', books: 2 }, { author: 'Frank Herbert', books: 1 }] });
	});

	it('does all this without 0012', async () => {
		const early = await createDb({ through: '0011_library.sql' });
		await early.migrate('0013_api.sql');
		const id = await early.user('early');
		const { key } = await early.rpc(id, 'create_api_key', { p_name: 'k', p_write: true });
		const saved = await early.rpc(null, 'api_call', { p_key: key, p_calls: JSON.stringify([{ fn: 'save_reading_log', args: book }, { fn: 'my_stats' }]) });
		expect(saved.results[1].finished).toBe(1);
	}, 60_000);
});
