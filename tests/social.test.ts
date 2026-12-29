import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, type Db } from './support/db';

let db: Db;
let ada: string, bob: string, cy: string;
let essay: string, draft: string, log: string;

beforeAll(async () => {
	db = await createDb();
	[ada, bob, cy] = [await db.user('ada'), await db.user('bob'), await db.user('cyd')];
	const write = async (title: string, isPublic: boolean) =>
		(await db.rpc(ada, 'save_essay', { p_id: null, p_title: title, p_content: 'Words.', p_is_public: isPublic, p_expected_rev: null, p_client_id: null })).id;
	essay = await write('Out', true);
	draft = await write('Hidden', false);
	log = (await db.rpc(ada, 'save_reading_log', {
		p_id: null, p_book_id: 'OL1W', p_title: 'A Book', p_author: null, p_cover_url: null, p_rating: 4.5, p_liked: null,
		p_reread: false, p_review: 'Good.', p_start_date: null, p_end_date: '2026-01-02'
	})).id;
});
beforeEach(() => db.pg.exec('delete from likes; delete from comments; delete from follows; delete from blocks; delete from notifications; delete from rate_buckets'));

const comment = (as: string | null, body: string, parent: string | null = null, id = essay) =>
	db.rpc(as, 'add_comment', { p_kind: 'essay', p_id: id, p_body: body, p_parent_id: parent });
const discussion = (as: string | null, kind = 'essay', id = essay) => db.rpc(as, 'discussion', { p_kind: kind, p_id: id });
const news = async (as: string) => (await db.rpc(as, 'list_notifications', { p_named: true })).items.map((n: any) => `${n.actor.username} ${n.kind}`);

describe('privacy of the new tables', () => {
	it.each(['follows', 'blocks', 'likes', 'comments', 'comment_likes', 'notifications', 'reports', 'recovery_codes', 'open_reports'])('%s is closed to the table API', async (table) => {
		for (const role of ['anon', 'authenticated']) {
			await expect(db.pg.transaction(async (tx) => {
				await tx.exec(`set local role ${role}`);
				await tx.query(`select * from public.${table}`);
			})).rejects.toThrow(/permission denied/);
		}
	});
	it('keeps internals and personal calls from strangers', async () => {
		await expect(db.rpc(bob, 'notify', { p_user: ada, p_actor: cy, p_kind: 'like' })).rejects.toThrow(/permission denied/);
		await expect(db.rpc(bob, 'feed_core', { p_limit: 1, p_cursor: null, p_kind: 'all', p_reader: ada })).rejects.toThrow(/permission denied/);
		for (const fn of ['my_social', 'list_notifications', 'export_own_data', 'create_recovery_code']) await expect(db.rpc(null, fn)).rejects.toThrow(/permission denied/);
	});
});

describe('likes', () => {
	it('counts one per reader and tells the author once', async () => {
		for (const on of [true, true, false, true]) await db.rpc(bob, 'set_like', { p_kind: 'essay', p_id: essay, p_on: on });
		await db.rpc(ada, 'set_like', { p_kind: 'essay', p_id: essay, p_on: true });
		expect(await discussion(bob)).toMatchObject({ likeCount: 2, liked: true });
		expect(await discussion(null)).toMatchObject({ likeCount: 2, liked: false });
		expect(await news(ada)).toEqual(['bob like']);
	});
	it('does not reach drafts', async () => {
		expect(await db.rpc(bob, 'set_like', { p_kind: 'essay', p_id: draft, p_on: true })).toMatchObject({ ok: false, error: 'not_found' });
		expect(await discussion(bob, 'essay', draft)).toBeNull();
		expect(await comment(bob, 'hi', null, draft)).toMatchObject({ ok: false, error: 'not_found' });
	});
	it('shows up on feed and profile rows', async () => {
		await db.rpc(bob, 'set_like', { p_kind: 'log', p_id: log, p_on: true });
		const feed = await db.rpc(null, 'feed_page');
		expect(feed.items.find((i: any) => i.id === log)).toMatchObject({ likeCount: 1, commentCount: 0, author: { username: 'ada' } });
		expect((await db.rpc(null, 'list_logs', { p_username: 'ada' })).items[0].likeCount).toBe(1);
	});
});

describe('comments', () => {
	it('nests one level deep and notifies each person once', async () => {
		const first = (await comment(bob, '  Nice.\n\n\n\nReally. ')).comment;
		expect(first.body).toBe('Nice.\n\nReally.');
		const second = (await comment(cy, 'Agreed', first.id)).comment;
		const third = (await comment(ada, 'Thanks', second.id)).comment;
		expect(third.parentId).toBe(first.id);
		expect(await news(ada)).toEqual(['cyd comment', 'bob comment']);
		expect(await news(bob)).toEqual(['cyd reply']);
		expect(await news(cy)).toEqual(['ada reply']);
	});
	it('keeps a place for a deleted comment that was answered, until the answers go', async () => {
		const first = (await comment(bob, 'one')).comment;
		const reply = (await comment(cy, 'two', first.id)).comment;
		expect(await db.rpc(cy, 'delete_comment', { p_id: first.id })).toMatchObject({ ok: false });
		expect(await db.rpc(ada, 'delete_comment', { p_id: first.id })).toMatchObject({ ok: true, kept: true });
		const d = await discussion(null);
		expect(d.commentCount).toBe(1);
		expect(d.comments[0]).toMatchObject({ id: first.id, body: null, author: null });
		await db.rpc(cy, 'delete_comment', { p_id: reply.id });
		expect((await discussion(null)).comments).toEqual([]);
	});
	it('can be liked, and shows when the author of the page did', async () => {
		const { id } = (await comment(bob, 'one')).comment;
		const like = (who: string | null, on = true, what = id) => db.rpc(who, 'set_comment_like', { p_id: what, p_on: on });
		expect(await like(cy)).toMatchObject({ ok: true, liked: true, likeCount: 1, hearted: false });
		expect(await like(ada)).toMatchObject({ likeCount: 2, hearted: true });
		expect(await like(ada)).toMatchObject({ likeCount: 2 });
		expect((await discussion(cy)).comments[0]).toMatchObject({ likeCount: 2, liked: true, hearted: true, pinned: false });
		expect((await discussion(null)).comments[0]).toMatchObject({ likeCount: 2, liked: false, hearted: true });
		expect(await news(bob)).toEqual(['ada comment_like', 'cyd comment_like']);
		expect(await like(ada, false)).toMatchObject({ liked: false, likeCount: 1, hearted: false });
		expect(await news(bob)).toEqual(['cyd comment_like']);
		expect((await db.rpc(cy, 'export_own_data')).likedComments).toMatchObject([{ body: 'one' }]);
		// One's own is no news, and says nothing about the page's author.
		const own = (await comment(ada, 'mine')).comment;
		expect(await like(ada, true, own.id)).toMatchObject({ likeCount: 1, hearted: false });
		expect(await news(ada)).toEqual(['bob comment']);
		await expect(like(null)).rejects.toThrow(/permission denied/);
		await db.rpc(bob, 'set_block', { p_username: 'cyd', p_on: true });
		await like(cy, false);
		expect(await like(cy)).toMatchObject({ ok: false });
	});
	it('can be pinned to the top by the author of the page, up to three', async () => {
		const ids: string[] = [];
		for (const n of ['a', 'b', 'c', 'd']) ids.push((await comment(bob, n)).comment.id);
		const answer = (await comment(cy, 'under a', ids[0])).comment.id;
		const pin = (who: string, id: string, on = true) => db.rpc(who, 'set_comment_pin', { p_id: id, p_on: on });
		const order = async () => (await discussion(null)).comments.filter((c: any) => !c.parentId).map((c: any) => c.body);
		expect(await pin(bob, ids[0])).toMatchObject({ ok: false, error: 'not_found' });
		expect(await pin(ada, answer)).toMatchObject({ ok: false, error: 'validation' });
		for (const id of [ids[3], ids[2], ids[2], ids[1]]) expect(await pin(ada, id)).toEqual({ ok: true, pinned: true });
		expect(await pin(ada, ids[0])).toMatchObject({ ok: false, error: 'limit' });
		expect(await order()).toEqual(['d', 'c', 'b', 'a']);
		expect((await news(bob)).filter((n: string) => n === 'ada pin')).toHaveLength(3);
		expect(await pin(ada, ids[3], false)).toEqual({ ok: true, pinned: false });
		expect(await order()).toEqual(['c', 'b', 'a', 'd']);
		// A place that is kept for the answers is not a pinned one.
		await comment(cy, 'under c', ids[2]);
		await db.rpc(cy, 'set_comment_like', { p_id: ids[2], p_on: true });
		await db.rpc(bob, 'delete_comment', { p_id: ids[2] });
		expect((await discussion(null)).comments.find((c: any) => c.id === ids[2])).toMatchObject({ body: null, pinned: false, likeCount: 0 });
	});
	it('refuses empty, oversized and flooding', async () => {
		expect(await comment(bob, ' \n ')).toMatchObject({ error: 'validation' });
		expect(await comment(bob, 'x'.repeat(2001))).toMatchObject({ error: 'validation' });
		for (let i = 0; i < 20; i++) await comment(bob, `n${i}`);
		expect(await comment(bob, 'more')).toMatchObject({ error: 'rate_limited' });
	});
});

describe('follow and block', () => {
	const follow = (as: string, who: string, on = true) => db.rpc(as, 'set_follow', { p_username: who, p_on: on });
	it('drives the following feed, counts and lists', async () => {
		expect((await db.rpc(bob, 'following_feed')).items).toEqual([]);
		expect(await follow(bob, 'ada')).toMatchObject({ ok: true, followerCount: 1 });
		expect(await follow(bob, 'bob')).toMatchObject({ ok: false });
		const feed = await db.rpc(bob, 'following_feed', { p_limit: 1 });
		expect(feed.items).toHaveLength(1);
		const next = await db.rpc(bob, 'following_feed', { p_limit: 5, p_cursor: feed.nextCursor });
		expect(next.items).toHaveLength(1);
		expect(next.items[0].id).not.toBe(feed.items[0].id);
		expect((await db.rpc(null, 'follow_list', { p_username: 'ada', p_kind: 'followers' })).items[0].username).toBe('bob');
		expect(await db.rpc(null, 'public_profile', { p_username: 'bob' })).toMatchObject({ followingCount: 1, followerCount: 0 });
	});
	it('tells followers about a first publication only', async () => {
		await follow(bob, 'ada');
		for (const on of [true, false, true]) await db.rpc(ada, 'set_essay_visibility', { p_id: draft, p_is_public: on });
		expect(await news(bob)).toEqual(['ada publish']);
		await db.rpc(ada, 'set_essay_visibility', { p_id: draft, p_is_public: false });
		expect(await news(bob)).toEqual([]);
		expect((await db.rpc(bob, 'my_social')).unread).toBe(0);
	});
	it('separates two people completely', async () => {
		await follow(bob, 'ada');
		await comment(bob, 'rude');
		await db.rpc(ada, 'set_block', { p_username: 'bob', p_on: true });
		expect((await db.rpc(bob, 'my_social')).following).toEqual([]);
		expect(await news(ada)).toEqual([]);
		expect((await discussion(ada)).comments).toEqual([]);
		expect((await discussion(bob)).canComment).toBe(false);
		expect(await comment(bob, 'again')).toMatchObject({ ok: false });
		expect(await follow(bob, 'ada')).toMatchObject({ ok: false });
		expect(await db.rpc(bob, 'set_like', { p_kind: 'essay', p_id: essay, p_on: true })).toMatchObject({ ok: false });
		expect((await db.rpc(ada, 'my_blocks')).map((b: any) => b.username)).toEqual(['bob']);
	});
});

it('marks read only what was shown', async () => {
	await db.rpc(bob, 'set_like', { p_kind: 'essay', p_id: essay, p_on: true });
	const [first] = (await db.rpc(ada, 'list_notifications')).items;
	await new Promise((r) => setTimeout(r, 5));
	await db.rpc(cy, 'set_like', { p_kind: 'essay', p_id: essay, p_on: true });
	await db.rpc(ada, 'mark_notifications_read', { p_until: new Date(first.createdAt).toISOString() });
	expect((await db.rpc(ada, 'my_social')).unread).toBe(1);
});

describe('profile', () => {
	const save = (over = {}) => db.rpc(ada, 'save_profile', { p_bio: 'Hi', p_link: null, p_favorites: '[]', ...over });
	const book = { bookId: '/works/OL1W', title: 'A', bookAuthor: null, coverUrl: null, extra: '<script>' };
	it('cleans what it is given', async () => {
		expect(await save({ p_link: 'example.com/me', p_favorites: JSON.stringify([book]) })).toMatchObject({
			ok: true, link: 'https://example.com/me', favorites: [{ bookId: 'OL1W', title: 'A', bookAuthor: null, coverUrl: null }]
		});
		for (const bad of ['javascript:alert(1)', 'nope', 'https://a@b.c']) expect(await save({ p_link: bad })).toMatchObject({ ok: false, field: 'link' });
		expect(await save({ p_favorites: JSON.stringify(Array(5).fill(book)) })).toMatchObject({ field: 'favorites' });
		expect(await save({ p_favorites: JSON.stringify([{ ...book, coverUrl: 'https://evil.example/x.jpg' }]) })).toMatchObject({ field: 'favorites' });
	});
});

it('summarises a book and ranks what is read', async () => {
	expect(await db.rpc(null, 'book_stats', { p_book_id: 'OL1W' })).toMatchObject({ average: 4.5, ratings: 1, distribution: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0] });
	expect(await db.rpc(null, 'popular_books')).toMatchObject([{ bookId: 'OL1W', readers: 1 }]);
});

it('keeps a copy of what was reported', async () => {
	const c = (await comment(bob, 'something vile')).comment;
	expect(await db.rpc(cy, 'report_content', { p_kind: 'comment', p_id: c.id, p_reason: 'harassment' })).toEqual({ ok: true });
	expect(await db.rpc(cy, 'report_content', { p_kind: 'essay', p_id: draft, p_reason: 'spam' })).toMatchObject({ ok: false });
	await db.rpc(bob, 'delete_comment', { p_id: c.id });
	expect((await db.pg.query('select snapshot, author, reporter from open_reports')).rows).toEqual([{ snapshot: 'something vile', author: 'bob', reporter: 'cyd' }]);
});

it('exports everything, drafts included', async () => {
	const data = await db.rpc(ada, 'export_own_data');
	expect(data.essays.map((e: any) => e.title)).toEqual(['Out', 'Hidden']);
	expect(data.diary).toHaveLength(1);
});

it('resets a password with a code exactly once and ends other sessions', async () => {
	const { code } = await db.rpc(bob, 'create_recovery_code');
	expect(code).toMatch(/^T[0-9A-F]{3}(-[0-9A-F]{4}){7}$/);
	expect((await db.pg.query<{ h: string }>(`select encode(code_hash, 'escape') h from recovery_codes`)).rows[0].h).not.toContain(code);
	await db.pg.query('insert into auth.sessions (user_id) values ($1)', [bob]);
	const reset = (over = {}) => db.rpc(null, 'reset_password_with_code', { p_username: '@Bob', p_code: code.toLowerCase().replaceAll('-', ' '), p_password: 'new password', ...over });
	expect(await reset({ p_username: 'ada' })).toMatchObject({ ok: false });
	expect(await reset({ p_password: 'x' })).toMatchObject({ ok: false, field: 'password' });
	expect(await reset()).toEqual({ ok: true });
	expect(await reset()).toMatchObject({ ok: false });
	const { rows } = await db.pg.query<any>(`select encrypted_password = extensions.crypt('new password', encrypted_password) as ok, (select count(*)::int from auth.sessions) as sessions from auth.users where id = $1`, [bob]);
	expect(rows[0]).toEqual({ ok: true, sessions: 0 });
});

it('deletes an account and everything attached to it', async () => {
	const dee = await db.user('dee');
	await db.rpc(dee, 'set_follow', { p_username: 'ada', p_on: true });
	const bye = (await comment(dee, 'bye')).comment;
	await comment(bob, 'Come back', bye.id);
	await db.rpc(dee, 'set_like', { p_kind: 'essay', p_id: essay, p_on: true });
	expect(await db.rpc(dee, 'delete_own_account', { p_confirm: 'dee' })).toMatchObject({ ok: true });
	// Somebody else's answer is theirs, and stays.
	expect(await discussion(null)).toMatchObject({ likeCount: 0, commentCount: 1, comments: [{ body: 'Come back', parentId: null }] });
	expect(await news(ada)).toEqual(['bob comment']);
});
