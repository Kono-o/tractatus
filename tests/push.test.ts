import { createPublicKey, verify } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { deliver, encrypt, isKnown, permit, publicKey, tell, type What } from '../src/lib/server/push';
import { createDb, type Db } from './support/db';

vi.mock('$env/static/public', () => ({ PUBLIC_SUPABASE_URL: 'http://db.test', PUBLIC_SUPABASE_ANON_KEY: 'anon' }));

const KEY = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const SECRET = 'BTBZMqHH6r4Tts7J_aSIgg';
const OWN = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw';
const OPEN = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
const at = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;

describe('what goes over the wire', () => {
	it('is encrypted as in the example of RFC 8291', () => {
		const sealed = encrypt('When I grow up, I want to be a watermelon', { key: KEY, secret: SECRET }, Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url'), Buffer.from(OWN, 'base64url'));
		expect(sealed.toString('base64url')).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
	});
	it('is signed with the key a device was given', () => {
		expect(publicKey(OWN)).toBe(OPEN);
		const [, claim, signature] = /^vapid t=(.+)\.([^.]+), k=/.exec(permit(at('x'), OWN, 'https://us.example', 0))!;
		const point = Buffer.from(OPEN, 'base64url');
		const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') }, format: 'jwk' });
		expect(verify('sha256', Buffer.from(claim), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))).toBe(true);
		expect(JSON.parse(Buffer.from(claim.split('.')[1], 'base64url').toString())).toEqual({ aud: 'https://fcm.googleapis.com', exp: 43200, sub: 'https://us.example' });
	});
	it('goes to push services and to nobody else', () => {
		const known = (endpoint: string) => isKnown({ endpoint, key: KEY, secret: SECRET });
		for (const yes of [at('a:b'), 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-by3p.notify.windows.com/w/?token=x']) expect(known(yes), yes).toBe(true);
		for (const no of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/fcm.googleapis.com/', 'https://a@evil.example/', 'https://fcm.googleapis.com@evil.example/x', 'https://169.254.169.254/x', 'https://evil.example/.notify.windows.com/x']) expect(known(no), no).toBe(false);
	});
	it('says which devices are gone, and one that fails keeps no other waiting', async () => {
		const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
		const answer = async (url: any) => {
			if (String(url).endsWith('broken')) throw new Error('no line');
			return new Response(null, { status: String(url).endsWith('gone') ? 410 : 201 });
		};
		const news = tell({ kind: 'follow', actor: { userId: 'u', username: 'bob', avatarSeed: 's', avatarUrl: null }, title: null, body: null, slug: null, bookId: null, owner: null, mine: false }, 'https://us.example')!;
		const to = ['fine', 'gone', 'broken', 'also-fine'].map((name) => ({ endpoint: at(name), key: KEY, secret: SECRET }));
		expect(await deliver(news, to, OWN, 'https://us.example', answer as typeof fetch)).toEqual({ sent: 2, gone: [at('gone')] });
		quiet.mockRestore();
	});
});

let db: Db;
let ada: string, bob: string, cy: string;
const session: Record<string, string> = {};
const claimed = (who: string) => session[who];
beforeAll(async () => {
	db = await createDb();
	// Stands in for pg_net, and keeps what would have been sent.
	await db.pg.exec(`create schema net; create table net.sent (id serial, url text, body jsonb, headers jsonb);
		create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
		returns bigint language sql as $$ insert into net.sent (url, body, headers) values (url, body, headers) returning id $$;`);
	[ada, bob, cy] = [await db.user('ada'), await db.user('bob'), await db.user('cyd')];
	for (const who of [ada, bob, cy]) session[who] = (await db.pg.query<{ id: string }>('insert into auth.sessions (user_id) values ($1) returning id', [who])).rows[0].id;
});
beforeEach(async () => {
	await db.pg.exec(`delete from chats; delete from follows; delete from blocks; delete from notifications; delete from push_devices; delete from push_target; delete from rate_buckets;
		insert into push_target (url, token) values ('https://us.example/api/push', repeat('t', 40));`);
	for (const [who, name] of [[ada, 'ada'], [bob, 'bob'], [cy, 'cyd']]) await save(who, name);
	await db.pg.exec('delete from net.sent');
});
const save = (who: string, name: string, as = claimed(who)) => db.rpc(who, 'save_push', { p_endpoint: at(name), p_key: KEY, p_secret: SECRET }, as);
/** What was sent since the last time: the words, and to which devices. */
async function sent(): Promise<{ title: string; body: string; path: string; tag: string; to: string[] }[]> {
	const { rows } = await db.pg.query<{ url: string; body: { what: What; to: { endpoint: string }[] }; headers: any }>('delete from net.sent returning url, body, headers');
	return rows.map(({ url, body, headers }) => {
		expect(url).toBe('https://us.example/api/push');
		expect(headers.authorization).toBe(`Bearer ${'t'.repeat(40)}`);
		const { title, body: more, path, tag } = tell(body.what, 'https://us.example')!;
		return { title, body: more, path, tag, to: body.to.map(({ endpoint }) => endpoint.split('/').pop()!).sort() };
	});
}
const follow = (who: string, whom: string) => db.rpc(who, 'set_follow', { p_username: whom, p_on: true });
const start = async (as: string, people: string[], more = {}) => (await db.rpc(as, 'start_chat', { p_people: people, ...more })).chat.id as string;
const send = (as: string, chat: string, body: string, more = {}) => db.rpc(as, 'send_message', { p_chat: chat, p_id: crypto.randomUUID(), p_body: body, ...more });

describe('a device', () => {
	it('is for whoever signed in on it last, and only while they are', async () => {
		await follow(ada, 'bob');
		expect(await sent()).toMatchObject([{ to: ['bob'] }]);
		await save(cy, 'bob');
		await follow(cy, 'bob');
		expect(await sent()).toEqual([]);
		await save(bob, 'bob');
		const { rows: [{ id }] } = await db.pg.query<{ id: string }>('insert into auth.sessions (user_id) values ($1) returning id', [bob]);
		await save(bob, 'phone', id);
		await db.rpc(cy, 'set_follow', { p_username: 'bob', p_on: false });
		await follow(cy, 'bob');
		expect(await sent()).toMatchObject([{ to: ['bob', 'phone'] }]);
		await db.pg.query('delete from auth.sessions where id = $1', [id]);
		await start(ada, ['bob']).then((chat) => send(ada, chat, 'Hello'));
		expect(await sent()).toMatchObject([{ to: ['bob'] }]);
	});
	it('needs a session and an address of a push service', async () => {
		expect(await save(bob, 'x', crypto.randomUUID())).toMatchObject({ ok: false, error: 'unauthenticated' });
		await expect(db.rpc(null, 'save_push', { p_endpoint: at('x'), p_key: KEY, p_secret: SECRET })).rejects.toThrow(/permission denied/);
		for (const p_endpoint of ['https://evil.example/x', 'https://fcm.googleapis.com.evil.example/x', 'https://fcm.googleapis.com@evil.example/x', 'http://fcm.googleapis.com/x', null])
			expect(await db.rpc(bob, 'save_push', { p_endpoint, p_key: KEY, p_secret: SECRET }, claimed(bob))).toMatchObject({ ok: false, error: 'validation' });
		expect(await db.rpc(bob, 'save_push', { p_endpoint: at('x'), p_key: 'short', p_secret: SECRET }, claimed(bob))).toMatchObject({ ok: false, error: 'validation' });
	});
	it('can be taken off by whoever knows its address', async () => {
		expect(await db.rpc(null, 'drop_push', { p_endpoints: [at('bob'), at('nobody')] })).toEqual({ ok: true, gone: 1 });
		await follow(ada, 'bob');
		expect(await sent()).toEqual([]);
	});
	it('is seen by nobody else, and neither is the word for the website', async () => {
		for (const table of ['push_devices', 'push_target'])
			for (const role of ['anon', 'authenticated'])
				await expect(db.pg.transaction(async (tx) => {
					await tx.exec(`set local role ${role}`);
					await tx.query(`select * from public.${table}`);
				})).rejects.toThrow(/permission denied/);
		await expect(db.rpc(ada, 'post_push', { p_what: '{}', p_users: [bob] })).rejects.toThrow(/permission denied/);
		await expect(db.rpc(ada, 'tell_everyone_of_the_year')).rejects.toThrow(/permission denied/);
	});
});

describe('messages', () => {
	it('reach the others, but not whoever wrote it, muted it, or has blocked them', async () => {
		await follow(bob, 'ada');
		await sent();
		const chat = await start(ada, ['bob']);
		await send(ada, chat, 'Have you read it?');
		expect(await sent()).toEqual([{ title: '@ada', body: 'Have you read it?', path: `/messages/${chat}`, tag: `chat:${chat}`, to: ['bob'] }]);
		await db.rpc(bob, 'mute_chat', { p_chat: chat, p_on: true });
		await send(ada, chat, 'Well?');
		expect(await sent()).toEqual([]);
		for (const who of [bob, cy]) await follow(who, 'ada');
		const group = await start(ada, ['bob', 'cyd'], { p_title: 'The circle', p_group: true });
		await sent();
		await db.rpc(cy, 'set_block', { p_username: 'bob', p_on: true });
		await db.rpc(bob, 'answer_request', { p_chat: group, p_accept: true });
		await send(bob, group, 'Thursday');
		expect(await sent()).toMatchObject([{ title: 'The circle', body: '@bob: Thursday', to: ['ada'] }]);
	});
	it('tell whoever wrote one that it is liked', async () => {
		const chat = await start(ada, ['bob']);
		await db.rpc(bob, 'answer_request', { p_chat: chat, p_accept: true });
		const { message } = await send(ada, chat, 'Read it');
		const { message: card } = await send(ada, chat, '', { p_refs: JSON.stringify([{ kind: 'reader', id: cy }]) });
		await sent();
		await db.rpc(bob, 'set_message_like', { p_id: message.id, p_on: true });
		await db.rpc(bob, 'set_message_like', { p_id: message.id, p_on: true });
		expect(await sent()).toEqual([{ title: '@bob liked your message', body: 'Read it', path: `/messages/${chat}`, tag: `liked:${chat}`, to: ['ada'] }]);
		await db.rpc(bob, 'set_message_like', { p_id: card.id, p_on: true });
		expect(await sent()).toMatchObject([{ title: '@bob liked your message', body: 'A reader: @cyd', to: ['ada'] }]);
		// Not to oneself, and not where it is quiet.
		await db.rpc(ada, 'set_message_like', { p_id: message.id, p_on: true });
		await db.rpc(ada, 'mute_chat', { p_chat: chat, p_on: true });
		await db.rpc(bob, 'set_message_like', { p_id: message.id, p_on: false });
		await db.rpc(bob, 'set_message_like', { p_id: message.id, p_on: true });
		expect(await sent()).toEqual([]);
	});
	it('are all heard, also those of somebody who was not answered yet', async () => {
		const chat = await start(ada, ['bob']);
		await send(ada, chat, 'Hello');
		await send(ada, chat, 'Hello?');
		expect(await sent()).toMatchObject([{ title: '@ada wants to write to you', body: 'Hello', to: ['bob'] }, { title: '@ada wants to write to you', body: 'Hello?', to: ['bob'] }]);
		await send(bob, chat, 'Hi');
		await send(ada, chat, 'There you are');
		expect((await sent()).map(({ title, body, to }) => [title, body, ...to])).toEqual([['@bob', 'Hi', 'ada'], ['@ada', 'There you are', 'bob']]);
	});
	it('of a group somebody was asked into are told once, until they are in it', async () => {
		const group = await start(ada, ['bob'], { p_title: 'The circle', p_group: true });
		await sent();
		await send(ada, group, 'Hello');
		await send(ada, group, 'Hello?');
		expect(await sent()).toMatchObject([{ body: '@ada: Hello', to: ['bob'] }]);
		await db.rpc(bob, 'answer_request', { p_chat: group, p_accept: true });
		await sent();
		await send(ada, group, 'Welcome');
		expect(await sent()).toMatchObject([{ body: '@ada: Welcome', to: ['bob'] }]);
	});
	it('say what was sent when there are no words', async () => {
		await follow(bob, 'ada');
		await sent();
		await send(ada, await start(ada, ['bob']), '', { p_refs: JSON.stringify([{ kind: 'reader', id: cy }]) });
		expect(await sent()).toMatchObject([{ title: '@ada', body: 'Sent a reader: @cyd' }]);
		const chat = await start(ada, ['bob']);
		const book = { kind: 'book', bookId: 'OL1W', title: 'Ethics', bookAuthor: 'Spinoza', coverUrl: null };
		await send(ada, chat, '', { p_refs: JSON.stringify([book]) });
		await send(ada, chat, '', { p_refs: JSON.stringify([book, { ...book, bookId: 'OL2W' }]) });
		await send(ada, chat, 'This one', { p_refs: JSON.stringify([book]) });
		await send(ada, chat, '', { p_refs: JSON.stringify([{ kind: 'link', url: 'https://example.com/', title: '', description: '', image: null }]) });
		expect((await sent()).map(({ body }) => body)).toEqual(['Sent a book: Ethics', 'Sent 2 things', 'This one', 'Sent a link']);
	});
});

describe('news', () => {
	it('of an essay goes to all followers at once, and what they say comes back', async () => {
		await follow(bob, 'ada');
		await follow(cy, 'ada');
		expect(await sent()).toMatchObject([{ title: '@bob started following you', path: '/@bob', to: ['ada'] }, { title: '@cyd started following you' }]);
		const { id } = await db.rpc(ada, 'save_essay', { p_id: null, p_title: 'On limits', p_content: 'Words.', p_is_public: true, p_expected_rev: null, p_client_id: null });
		expect(await sent()).toEqual([{ title: '@ada published an essay', body: 'On limits', path: '/@ada/on-limits', tag: 'publish:/@ada/on-limits', to: ['bob', 'cyd'] }]);
		await db.rpc(bob, 'set_like', { p_kind: 'essay', p_id: id, p_on: true });
		expect(await sent()).toMatchObject([{ title: '@bob liked your essay', body: 'On limits', to: ['ada'] }]);
		const { comment } = await db.rpc(bob, 'add_comment', { p_kind: 'essay', p_id: id, p_body: 'Too short.' });
		expect(await sent()).toMatchObject([{ title: '@bob commented on On limits', body: 'Too short.', path: `/@ada/on-limits#comment-${comment.id}`, to: ['ada'] }]);
		await db.rpc(ada, 'add_comment', { p_kind: 'essay', p_id: id, p_body: 'It is.', p_parent_id: comment.id });
		expect(await sent()).toMatchObject([{ title: '@ada replied to you', body: 'It is.', to: ['bob'] }]);
		await db.rpc(ada, 'set_comment_like', { p_id: comment.id, p_on: true });
		await db.rpc(ada, 'set_comment_pin', { p_id: comment.id, p_on: true });
		expect(await sent()).toMatchObject([{ title: '@ada liked your comment', body: 'Too short.', path: `/@ada/on-limits#comment-${comment.id}`, to: ['bob'] }, { title: '@ada pinned your comment', to: ['bob'] }]);
	});
	it('of the year is told on the first of January, once, to those who have one', async () => {
		await db.pg.query(`insert into time_spent (user_id, day, kind, seconds) values ($1, '2026-05-01', 'reading', 600)`, [ada]);
		const told = async (now: string) => (await db.pg.query<{ n: number }>('select tell_everyone_of_the_year($1) as n', [now])).rows[0].n;
		expect(await told('2026-12-31T09:00:00Z')).toBe(0);
		expect(await told('2027-02-01T09:00:00Z')).toBe(0);
		expect(await sent()).toEqual([]);
		expect(await told('2027-01-01T09:00:00Z')).toBe(1);
		expect(await sent()).toMatchObject([{ title: 'Your 2026 is here', body: 'See what you read and wrote', path: '/year/2026', to: ['ada'] }]);
		expect(await told('2027-01-01T10:00:00Z')).toBe(0);
	});
	it('stays unsent, and nothing breaks, where nobody has set it up or the line is down', async () => {
		await db.pg.exec('delete from push_target');
		await follow(ada, 'bob');
		expect(await sent()).toEqual([]);
		await db.pg.exec(`insert into push_target (url, token) values ('https://us.example/api/push', repeat('t', 40)); alter table net.sent rename to away`);
		try {
			expect(await follow(cy, 'bob')).toMatchObject({ ok: true });
			expect((await db.pg.query(`select 1 from notifications where user_id = $1`, [bob])).rows).toHaveLength(2);
		} finally {
			await db.pg.exec('alter table net.away rename to sent');
		}
	});
});
