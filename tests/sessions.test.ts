import { beforeAll, expect, it } from 'vitest';
import { createDb, type Db } from './support/db';

let db: Db;
let ada: string;
let bob: string;
const begin = async (user: string, agent: string) => (await db.pg.query<{ id: string }>(`insert into auth.sessions (user_id, user_agent, created_at, updated_at) values ($1, $2, now() - interval '9 days', now() - interval '9 days') returning id`, [user, agent])).rows[0].id;
const agents = async (user: string | null, session: string | null) => (await db.rpc<any[]>(user, 'my_sessions', {}, session)).map((s) => s.agent);

beforeAll(async () => {
	db = await createDb();
	[ada, bob] = [await db.user('ada'), await db.user('bob')];
});

it('lists where somebody is signed in, this one first, and keeps the address to itself', async () => {
	const [old, here, phone] = [await begin(ada, 'old'), await begin(ada, 'here'), await begin(ada, 'phone')];
	await begin(bob, 'of bob');
	const gone = await begin(ada, 'over');
	await db.pg.query(`update auth.sessions set not_after = now() - interval '1 day' where id = $1`, [gone]);
	await db.pg.query(`update auth.sessions set refreshed_at = (now() - interval '2 hours') at time zone 'utc', ip = '203.0.113.7' where id = $1`, [phone]);
	const list = await db.rpc<any[]>(ada, 'my_sessions', {}, here);
	expect(list.map((s) => s.agent)).toEqual(['here', 'phone', 'old']);
	expect(list.map((s) => s.current)).toEqual([true, false, false]);
	expect(Math.round((Date.now() - Date.parse(list[1].seenAt)) / 3_600_000)).toBe(2);
	expect(JSON.stringify(list)).not.toContain('203.0.113.7');
	expect(Object.keys(list[0]).sort()).toEqual(['agent', 'createdAt', 'current', 'id', 'seenAt']);

	expect(await db.rpc(ada, 'end_session', { p_id: old }, here)).toEqual({ ok: true });
	expect(await agents(ada, here)).toEqual(['here', 'phone']);
	// Twice is no mistake.
	expect(await db.rpc(ada, 'end_session', { p_id: old }, here)).toEqual({ ok: true });
});

it('ends nobody else’s', async () => {
	const [his, mine] = [await begin(bob, 'his'), await begin(ada, 'mine')];
	await db.rpc(ada, 'end_session', { p_id: his }, mine);
	expect(await agents(bob, his)).toContain('his');
});

it('is of no use to someone who was signed out but still has a token', async () => {
	const [mine, thief] = [await begin(ada, 'mine'), await begin(ada, 'thief')];
	await db.rpc(ada, 'end_session', { p_id: thief }, mine);
	expect(await agents(ada, thief)).toEqual([]);
	expect(await db.rpc(ada, 'end_session', { p_id: mine }, thief)).toMatchObject({ ok: false, error: 'unauthenticated' });
	expect(await agents(ada, null)).toEqual([]);
	// Nor is somebody else's session.
	expect(await agents(ada, await begin(bob, 'his'))).toEqual([]);
	expect(await agents(ada, mine)).toContain('mine');
});

it('cannot be called without an account', async () => {
	await expect(db.rpc(null, 'my_sessions')).rejects.toThrow(/permission denied/);
	await expect(db.rpc(null, 'end_session', { p_id: ada })).rejects.toThrow(/permission denied/);
	await expect(db.rpc(ada, 'has_session')).rejects.toThrow(/permission denied/);
});
