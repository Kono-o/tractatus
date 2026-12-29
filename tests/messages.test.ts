import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, type Db } from './support/db';

let db: Db;
let ada: string, bob: string, cy: string, dee: string;
let essay: string, draft: string, log: string;

beforeAll(async () => {
	db = await createDb();
	[ada, bob, cy, dee] = [await db.user('ada'), await db.user('bob'), await db.user('cyd'), await db.user('dee')];
	const write = async (title: string, isPublic: boolean) =>
		(await db.rpc(ada, 'save_essay', { p_id: null, p_title: title, p_content: 'The *limits* of my [language](https://example.com).\n\n1. One thing\n2. Another—thing.', p_is_public: isPublic, p_expected_rev: null, p_client_id: null })).id;
	essay = await write('Out', true);
	draft = await write('Hidden', false);
	log = (await db.rpc(ada, 'save_reading_log', {
		p_id: null, p_book_id: 'OL1W', p_title: 'A Book', p_author: null, p_cover_url: null, p_rating: 4.5, p_liked: null,
		p_reread: false, p_review: 'Good, and short.', p_start_date: null, p_end_date: '2026-01-02'
	})).id;
});
beforeEach(() => db.pg.exec('delete from chats; delete from message_policies; delete from follows; delete from blocks; delete from comments; delete from rate_buckets'));

const follow = (who: string, whom: string) => db.rpc(who, 'set_follow', { p_username: whom, p_on: true });
const start = (as: string, people: string[], more = {}) => db.rpc(as, 'start_chat', { p_people: people, ...more });
const send = (as: string, chat: string, body: string, more = {}) => db.rpc(as, 'send_message', { p_chat: chat, p_id: crypto.randomUUID(), p_body: body, ...more });
const chats = async (as: string) => (await db.rpc(as, 'my_chats')).items;
const read = (as: string, chat: string, more = {}) => db.rpc(as, 'get_chat', { p_id: chat, ...more });
const texts = async (as: string, chat: string) => (await read(as, chat)).items.map((m: any) => m.body);
const refs = (...of: object[]) => ({ p_refs: JSON.stringify(of) });

describe('who can see what', () => {
	it.each(['chats', 'chat_members', 'chat_messages', 'message_policies', 'message_likes'])('%s is closed to the table API', async (table) => {
		for (const role of ['anon', 'authenticated']) {
			await expect(db.pg.transaction(async (tx) => {
				await tx.exec(`set local role ${role}`);
				await tx.query(`select * from public.${table}`);
			})).rejects.toThrow(/permission denied/);
		}
	});
	it('keeps the inner workings from everyone, and all of it from visitors', async () => {
		for (const fn of ['join_chat', 'chat_event', 'group_of', 'export_own_data_public']) await expect(db.rpc(bob, fn)).rejects.toThrow(/permission denied|does not exist/);
		for (const fn of ['my_chats', 'my_social', 'export_own_data']) await expect(db.rpc(null, fn)).rejects.toThrow(/permission denied/);
	});
	it('shows a conversation only to those in it', async () => {
		const { chat } = await start(ada, ['bob']);
		const { message } = await send(ada, chat.id, 'Hello');
		expect(await read(cy, chat.id)).toBeNull();
		expect(await send(cy, chat.id, 'Me too')).toMatchObject({ ok: false, error: 'not_found' });
		expect(await db.rpc(cy, 'delete_message', { p_id: message.id })).toMatchObject({ ok: false });
		expect(await db.rpc(cy, 'report_content', { p_kind: 'message', p_id: message.id, p_reason: 'spam' })).toMatchObject({ ok: false, error: 'not_found' });
		expect(await db.rpc(bob, 'report_content', { p_kind: 'message', p_id: message.id, p_reason: 'spam' })).toMatchObject({ ok: true });
		expect(await chats(cy)).toEqual([]);
	});
});

describe('between two', () => {
	it('is one conversation, whoever begins it, and unseen until something is said', async () => {
		await follow(bob, 'ada');
		const { chat } = await start(ada, ['bob']);
		expect((await start(ada, ['@Bob'])).chat.id).toBe(chat.id);
		expect((await start(bob, ['ada'])).chat.id).toBe(chat.id);
		expect([await chats(ada), await chats(bob)]).toEqual([[], []]);
		await send(ada, chat.id, '  Hello\n\n\n\nthere ');
		expect((await chats(bob))[0]).toMatchObject({ unread: 1, asked: false, last: { body: 'Hello\n\nthere', username: 'ada', mine: false }, people: [{ username: 'ada' }] });
		expect((await chats(ada))[0]).toMatchObject({ unread: 0, last: { mine: true } });
		expect((await db.rpc(bob, 'my_social')).chats).toBe(1);
	});
	it('takes a message sent twice for one', async () => {
		const { chat } = await start(ada, ['bob']);
		const once = { p_chat: chat.id, p_id: crypto.randomUUID(), p_body: 'Once' };
		await db.rpc(ada, 'send_message', once);
		expect(await db.rpc(ada, 'send_message', once)).toMatchObject({ ok: true, message: { body: 'Once' } });
		expect(await texts(ada, chat.id)).toEqual(['Once']);
		expect(await db.rpc(bob, 'send_message', once)).toMatchObject({ ok: false });
	});
	it('says how far the other has read, and what is new since', async () => {
		await follow(bob, 'ada');
		const { chat } = await start(ada, ['bob']);
		const { message } = await send(ada, chat.id, 'One');
		const before = await read(bob, chat.id);
		await db.rpc(bob, 'read_chat', { p_chat: chat.id, p_message: message.id });
		expect((await chats(bob))[0].unread).toBe(0);
		expect((await read(ada, chat.id)).seen).toEqual([{ userId: bob, at: message.createdAt }]);
		await db.pg.exec(`update chat_messages set changed_at = changed_at - interval '1 minute'`);
		await send(ada, chat.id, 'Two');
		expect((await read(bob, chat.id, { p_since: before.at })).items.map((m: any) => m.body)).toEqual(['Two']);
		// So is something unsent, to whoever has it open.
		await db.rpc(ada, 'delete_message', { p_id: message.id });
		expect((await read(bob, chat.id, { p_since: before.at })).items).toMatchObject([{ body: '', deleted: true }, { body: 'Two' }]);
	});
	it('comes in pages from the newest', async () => {
		const { chat } = await start(ada, ['bob']);
		await db.rpc(bob, 'answer_request', { p_chat: chat.id, p_accept: true });
		for (let i = 0; i < 5; i++) await send(ada, chat.id, String(i));
		const first = await read(ada, chat.id, { p_limit: 3 });
		expect(first.items.map((m: any) => m.body)).toEqual(['2', '3', '4']);
		const second = await read(ada, chat.id, { p_limit: 3, p_cursor: first.nextCursor });
		expect(second.items.map((m: any) => m.body)).toEqual(['0', '1']);
		expect([first.hasMore, second.hasMore]).toEqual([true, false]);
	});
	it('answers a message by what it said, and says when that was unsent', async () => {
		const { chat } = await start(ada, ['bob']);
		const { message } = await send(ada, chat.id, 'Why?');
		expect((await send(bob, chat.id, 'Because', { p_reply_to: message.id })).message.reply).toMatchObject({ username: 'ada', body: 'Why?', deleted: false });
		await db.rpc(ada, 'delete_message', { p_id: message.id });
		expect((await read(bob, chat.id)).items).toHaveLength(1);
		expect((await read(bob, chat.id)).items[0].reply).toMatchObject({ body: '', deleted: true });
		// Nothing from another conversation can be answered here.
		const other = await start(ada, ['cyd']);
		const { message: away } = await send(ada, other.chat.id, 'Secret');
		expect((await send(bob, chat.id, 'Hm', { p_reply_to: away.id })).message.reply).toBeNull();
	});
	it('forgets what is unsent, for everybody', async () => {
		await follow(bob, 'ada');
		const { chat } = await start(ada, ['bob']);
		const { message: one } = await send(ada, chat.id, 'One');
		const { message: two } = await send(ada, chat.id, 'Two');
		const { message: answer } = await send(bob, chat.id, 'Which?', { p_reply_to: two.id });
		await db.rpc(ada, 'set_message_like', { p_id: answer.id, p_on: true });
		expect(await db.rpc(bob, 'delete_message', { p_id: two.id })).toMatchObject({ ok: false });
		const { at } = await read(bob, chat.id);
		await db.pg.exec(`update chat_messages set changed_at = changed_at - interval '1 minute'`);
		expect(await db.rpc(ada, 'delete_message', { p_id: two.id })).toMatchObject({ ok: true });
		expect(await texts(bob, chat.id)).toEqual(['One', 'Which?']);
		// Whoever has it open hears of it, and of the answer that repeated it.
		expect((await read(bob, chat.id, { p_since: at })).items).toMatchObject([{ id: two.id, body: '', deleted: true, likes: [] }, { id: answer.id, reply: { body: '', deleted: true } }]);
		await db.rpc(bob, 'delete_message', { p_id: answer.id });
		expect((await db.pg.query('select * from message_likes')).rows).toEqual([]);
		expect((await chats(bob))[0]).toMatchObject({ last: { body: 'One' } });
		// With nothing left it is as if it had never begun.
		await db.rpc(ada, 'delete_message', { p_id: one.id });
		expect([await chats(ada), await chats(bob)]).toEqual([[], []]);
		expect((await db.rpc(bob, 'my_social')).chats).toBe(0);
		await send(ada, chat.id, 'Again');
		expect((await chats(bob))[0]).toMatchObject({ last: { body: 'Again' } });
	});
	it('has messages that can be liked, by those in it', async () => {
		const { chat } = await start(ada, ['bob']);
		const { message } = await send(ada, chat.id, 'Read it');
		const like = (who: string, on = true) => db.rpc(who, 'set_message_like', { p_id: message.id, p_on: on });
		// Whoever was asked accepts first.
		for (const who of [bob, cy]) expect(await like(who)).toMatchObject({ ok: false, error: 'not_found' });
		await expect(db.rpc(null, 'set_message_like', { p_id: message.id, p_on: true })).rejects.toThrow(/permission denied/);
		await db.rpc(bob, 'answer_request', { p_chat: chat.id, p_accept: true });
		const { at } = await read(ada, chat.id);
		await db.pg.exec(`update chat_messages set changed_at = changed_at - interval '1 minute'`);
		await like(bob);
		expect(await like(bob)).toMatchObject({ ok: true, message: { likes: [bob] } });
		expect((await like(ada)).message.likes).toEqual([bob, ada]);
		expect((await read(ada, chat.id, { p_since: at })).items).toMatchObject([{ body: 'Read it', likes: [bob, ada] }]);
		expect((await like(ada, false)).message.likes).toEqual([bob]);
		expect((await db.rpc(bob, 'export_own_data')).likedMessages).toHaveLength(1);
		await db.rpc(ada, 'set_block', { p_username: 'bob', p_on: true });
		await like(bob, false);
		expect(await like(bob)).toMatchObject({ ok: false });
		await db.rpc(ada, 'delete_message', { p_id: message.id });
		expect(await like(ada)).toMatchObject({ ok: false, error: 'not_found' });
	});
	it('can be emptied on one side, and comes back with the next message', async () => {
		const { chat } = await start(ada, ['bob']);
		await send(ada, chat.id, 'Old');
		await db.rpc(ada, 'leave_chat', { p_chat: chat.id });
		expect(await chats(ada)).toEqual([]);
		expect(await texts(bob, chat.id)).toEqual(['Old']);
		await send(bob, chat.id, 'New');
		expect(await texts(ada, chat.id)).toEqual(['New']);
	});
});

describe('strangers', () => {
	it('ask first, and can only say so much', async () => {
		const { chat } = await start(ada, ['bob']);
		for (let i = 0; i < 5; i++) expect((await send(ada, chat.id, `${i}`)).ok).toBe(true);
		expect(await send(ada, chat.id, 'Hello?')).toMatchObject({ ok: false, error: 'limit' });
		expect((await chats(bob))[0]).toMatchObject({ asked: true, unread: 5 });
		// Until it is accepted, nobody is told that it was read.
		const last = (await read(bob, chat.id)).items.at(-1);
		await db.rpc(bob, 'read_chat', { p_chat: chat.id, p_message: last.id });
		expect((await read(ada, chat.id)).seen).toEqual([]);
		await db.rpc(bob, 'answer_request', { p_chat: chat.id, p_accept: true });
		expect((await chats(bob))[0].asked).toBe(false);
		expect((await send(ada, chat.id, 'Thanks')).ok).toBe(true);
	});
	it('are accepted by an answer, and gone when turned away', async () => {
		const { chat } = await start(ada, ['bob']);
		await send(ada, chat.id, 'Hi');
		await db.rpc(bob, 'answer_request', { p_chat: chat.id, p_accept: false });
		expect(await chats(bob)).toEqual([]);
		await send(ada, chat.id, 'Again');
		expect((await chats(bob))[0]).toMatchObject({ asked: true, unread: 1 });
		await send(bob, chat.id, 'Fine');
		expect((await chats(bob))[0].asked).toBe(false);
	});
	it('can be kept out', async () => {
		await db.rpc(bob, 'set_message_policy', { p_who: 'following' });
		expect((await db.rpc(bob, 'my_social')).messagesFrom).toBe('following');
		expect(await start(ada, ['bob'])).toMatchObject({ ok: false, message: '@bob only takes messages from people they follow.' });
		await follow(bob, 'ada');
		expect((await start(ada, ['bob'])).ok).toBe(true);
		await db.rpc(cy, 'set_message_policy', { p_who: 'nobody' });
		expect(await start(ada, ['bob', 'cyd'])).toMatchObject({ ok: false, message: '@cyd does not take messages.' });
		expect(await db.rpc(cy, 'set_message_policy', { p_who: 'some' })).toMatchObject({ ok: false });
	});
	it('who were blocked cannot write, nor be written to', async () => {
		const { chat } = await start(ada, ['bob']);
		await send(ada, chat.id, 'Hi');
		await db.rpc(bob, 'set_block', { p_username: 'ada', p_on: true });
		expect(await send(ada, chat.id, 'Hello?')).toMatchObject({ ok: false });
		expect(await send(bob, chat.id, 'No')).toMatchObject({ ok: false });
		expect(await chats(bob)).toEqual([]);
		expect((await read(ada, chat.id)).canWrite).toBe(false);
		expect(await start(bob, ['ada', 'cyd'])).toMatchObject({ ok: false });
	});
	it('must exist, and be somebody else', async () => {
		expect(await start(ada, ['nobody'])).toMatchObject({ ok: false, message: 'There is no reader called @nobody.' });
		expect(await start(ada, ['ada'])).toMatchObject({ ok: false });
		expect(await start(ada, [])).toMatchObject({ ok: false });
	});
});

describe('groups', () => {
	const group = async () => {
		for (const who of [bob, cy, dee]) await follow(who, 'ada');
		return (await start(ada, ['bob', 'cyd'], { p_title: 'Seminar' })).chat;
	};
	it('are named, grow and shrink, and say so', async () => {
		const chat = await group();
		expect(chat).toMatchObject({ kind: 'group', title: 'Seminar', ownerId: ada });
		await send(ada, chat.id, 'Before');
		await db.rpc(bob, 'add_to_chat', { p_chat: chat.id, p_people: ['dee', 'cyd'] });
		// Whoever comes later does not see what was said before.
		expect(await texts(dee, chat.id)).toEqual(['@bob added @dee']);
		await db.rpc(ada, 'rename_chat', { p_chat: chat.id, p_title: ' Late  seminar ' });
		await db.rpc(ada, 'remove_from_chat', { p_chat: chat.id, p_username: 'cyd' });
		expect(await texts(ada, chat.id)).toEqual(['@ada started “Seminar”', 'Before', '@bob added @dee', '@ada named the group “Late seminar”', '@ada removed @cyd']);
		expect(await read(cy, chat.id)).toBeNull();
	});
	it('are run by one, and by the next when they leave', async () => {
		const chat = await group();
		expect(await db.rpc(bob, 'rename_chat', { p_chat: chat.id, p_title: 'Mine' })).toMatchObject({ ok: false });
		expect(await db.rpc(bob, 'remove_from_chat', { p_chat: chat.id, p_username: 'ada' })).toMatchObject({ ok: false });
		await db.rpc(ada, 'leave_chat', { p_chat: chat.id });
		const { chat: after } = await read(bob, chat.id);
		expect([bob, cy]).toContain(after.ownerId);
		expect(await db.rpc(after.ownerId, 'rename_chat', { p_chat: chat.id, p_title: 'Mine' })).toMatchObject({ ok: true });
		for (const who of [bob, cy]) await db.rpc(who, 'leave_chat', { p_chat: chat.id });
		expect((await db.pg.query('select 1 from chats')).rows).toEqual([]);
	});
	it('ask those who do not follow whoever adds them', async () => {
		await follow(bob, 'ada');
		const { chat } = await start(ada, ['bob', 'cyd']);
		expect(await chats(cy)).toMatchObject([{ asked: true }]);
		expect(await db.rpc(cy, 'add_to_chat', { p_chat: chat.id, p_people: ['dee'] })).toMatchObject({ ok: false });
		await db.rpc(cy, 'answer_request', { p_chat: chat.id, p_accept: false });
		expect(await chats(cy)).toEqual([]);
	});
	it('hide what a blocked reader says, and stay quiet when muted', async () => {
		const chat = await group();
		await db.rpc(bob, 'set_block', { p_username: 'cyd', p_on: true });
		await send(cy, chat.id, 'Hey');
		expect(await texts(bob, chat.id)).toEqual(['@ada started “Seminar”']);
		await db.rpc(bob, 'mute_chat', { p_chat: chat.id, p_on: true });
		await send(ada, chat.id, 'All');
		expect((await chats(bob))[0]).toMatchObject({ unread: 1, muted: true });
		expect((await db.rpc(bob, 'my_social')).chats).toBe(0);
	});
});

describe('pointing at something', () => {
	const book = { kind: 'book', bookId: '/works/OL1W', title: 'A Book', bookAuthor: null, coverUrl: null };
	it('brings the first four books of a list', async () => {
		const books = [5, 1, 2, 3, 4].map((n) => ({ bookId: `OL${n}W`, title: `Book ${n}`, bookAuthor: null, coverUrl: null, note: '' }));
		const list = await db.rpc(ada, 'save_list', { p_id: null, p_title: 'Ladders', p_description: '', p_ranked: true, p_public: true, p_books: JSON.stringify(books) });
		const { chat } = await start(ada, ['bob']);
		const { message } = await send(ada, chat.id, '', refs({ kind: 'list', id: list.id }));
		expect(message.refs).toMatchObject([{ kind: 'list', bookCount: 5, covers: [5, 1, 2, 3].map((n) => ({ title: `Book ${n}`, coverUrl: null })) }]);
	});
	it('shows it as it is now', async () => {
		const { chat } = await start(ada, ['bob']);
		const { message } = await send(ada, chat.id, '', refs({ kind: 'essay', id: essay, quote: 'limits of my language' }, { kind: 'log', id: log }, book, { kind: 'reader', id: cy }));
		expect(message.refs).toMatchObject([
			{ kind: 'essay', title: 'Out', slug: 'out', author: { username: 'ada' }, quote: 'limits of my language' },
			{ kind: 'log', bookId: 'OL1W', rating: 4.5, author: { username: 'ada' } },
			{ kind: 'book', bookId: 'OL1W', title: 'A Book' },
			{ kind: 'reader', author: { username: 'cyd' } }
		]);
		await db.rpc(ada, 'set_essay_visibility', { p_id: essay, p_is_public: false });
		expect((await read(bob, chat.id)).items[0].refs[0]).toEqual({ kind: 'essay', gone: true });
		await db.rpc(ada, 'set_essay_visibility', { p_id: essay, p_is_public: true });
	});
	it('takes only what is public, and only words that are in it', async () => {
		const comment = (...of: object[]) => db.rpc(bob, 'add_comment', { p_kind: 'essay', p_id: essay, p_body: '', ...refs(...of) });
		for (const quote of ['The “limits” of my language', 'One thing\nAnother—thing.', '']) expect(await comment({ kind: 'essay', id: essay, quote }), quote).toMatchObject({ ok: true });
		expect((await comment({ kind: 'log', id: log, quote: 'and short' })).comment).toMatchObject({ body: '', refs: [{ quote: 'and short' }] });
		for (const bad of [{ kind: 'essay', id: essay, quote: 'I never said this' }, { kind: 'essay', id: draft }, { kind: 'essay', id: 'x' }, { kind: 'essay' }, { kind: 'spell', id: essay }, { ...book, coverUrl: 'https://evil.example/a.jpg' }, { ...book, title: '' }, 7])
			expect(await comment(bad as object), JSON.stringify(bad)).toMatchObject({ ok: false });
		expect(await comment(book, book, book, book, book)).toMatchObject({ ok: false });
		expect(await comment()).toMatchObject({ ok: false, message: 'Write something first.' });
	});
	it('goes with a comment that is deleted', async () => {
		const { comment } = await db.rpc(bob, 'add_comment', { p_kind: 'essay', p_id: essay, p_body: 'See', ...refs(book) });
		await db.rpc(cy, 'add_comment', { p_kind: 'essay', p_id: essay, p_body: 'Seen', p_parent_id: comment.id });
		await db.rpc(bob, 'delete_comment', { p_id: comment.id });
		expect((await db.rpc(null, 'discussion', { p_kind: 'essay', p_id: essay })).comments[0]).toMatchObject({ body: null, refs: [] });
		expect((await db.pg.query(`select refs from comments where id = $1`, [comment.id])).rows).toEqual([{ refs: [] }]);
	});
});

it('gives everyone their own words to take along, and takes them away with the account', async () => {
	const eve = await db.user('eve');
	const { chat } = await start(eve, ['bob']);
	await send(eve, chat.id, 'Mine');
	await send(bob, chat.id, 'Yours');
	expect((await db.rpc(eve, 'export_own_data')).messages).toMatchObject([{ body: 'Mine', to: '@bob' }]);
	expect(await db.rpc(eve, 'delete_own_account', { p_confirm: 'eve' })).toMatchObject({ ok: true });
	expect(await texts(bob, chat.id)).toEqual(['Yours']);
	expect((await chats(bob))[0].people).toEqual([]);
	expect(await send(bob, chat.id, 'Hello?')).toMatchObject({ ok: false, error: 'not_found' });
});

describe('whoever is named', () => {
	it('is told so only by an app that knows how to', async () => {
		expect((await db.rpc(ada, 'list_notifications')).items.filter((n: any) => ['mention', 'cite'].includes(n.kind))).toEqual([]);
	});
	const notices = async (as: string) => (await db.rpc(as, 'list_notifications', { p_named: true })).items.map((n: any) => ({ kind: n.kind, title: n.title, body: n.body, comment: Boolean(n.commentId) }));
	const write = async (as: string, content: string, isPublic = true, of: { id?: string; rev?: number } = {}) =>
		db.rpc(as, 'save_essay', { p_id: of.id ?? null, p_title: 'Named', p_content: content, p_is_public: isPublic, p_expected_rev: of.rev ?? null, p_client_id: null });
	const comment = (as: string, body: string, more = {}) => db.rpc(as, 'add_comment', { p_kind: 'essay', p_id: essay, p_body: body, ...more });
	beforeEach(() => db.pg.exec("delete from notifications; delete from essays where title = 'Named'"));

	it('hears of an essay once it is out, and only once', async () => {
		await follow(bob, 'ada');
		await db.pg.exec('delete from notifications');
		const text = 'With [@bob](/@bob), @cyd and [this](/@dee/some-essay), but not `@ada` nor me@bob.';
		const saved = await write(ada, text, false);
		expect(await notices(cy)).toEqual([]);
		const out = await write(ada, text, true, saved);
		expect(await notices(bob)).toEqual([{ kind: 'mention', title: 'Named', body: null, comment: false }]);
		expect(await notices(cy)).toMatchObject([{ kind: 'mention' }]);
		expect(await notices(dee)).toMatchObject([{ kind: 'cite' }]);
		const again = await write(ada, `${text} More.`, true, out);
		await write(ada, 'Nobody now, then @dee.', true, again);
		expect([(await notices(bob)).length, (await notices(cy)).length, (await notices(dee)).length]).toEqual([1, 1, 1]);
	});
	it('hears of a comment once, however it concerns them', async () => {
		const { comment: first } = await comment(bob, 'I agree with @ada and @CYD.');
		expect(await notices(ada)).toEqual([{ kind: 'comment', title: 'Out', body: 'I agree with @ada and @CYD.', comment: true }]);
		expect(await notices(cy)).toMatchObject([{ kind: 'mention', comment: true }]);
		const { comment: next } = await comment(cy, '', refs({ kind: 'comment', id: first.id }));
		expect(next.refs).toMatchObject([{ kind: 'comment', body: 'I agree with @ada and @CYD.', author: { username: 'bob' }, title: 'Out', owner: 'ada' }]);
		expect(await notices(bob)).toMatchObject([{ kind: 'cite', comment: true }]);
	});
	it('is left alone by those they blocked, and by code and addresses', async () => {
		await db.rpc(cy, 'set_block', { p_username: 'bob', p_on: true });
		await comment(bob, '@cyd, mail dee@dee or see example.com/@dee');
		expect([await notices(cy), await notices(dee)]).toEqual([[], []]);
	});
	it('can be sent a comment, until it is deleted', async () => {
		const { comment: said } = await comment(bob, 'Well said.');
		const { chat } = await start(ada, ['cyd']);
		const { message } = await send(ada, chat.id, '', refs({ kind: 'comment', id: said.id, quote: 'well said' }));
		expect(message.refs).toMatchObject([{ kind: 'comment', body: 'Well said.' }]);
		await db.rpc(bob, 'delete_comment', { p_id: said.id });
		expect((await read(cy, chat.id)).items[0].refs).toEqual([{ kind: 'comment', gone: true }]);
		expect(await send(ada, chat.id, '', refs({ kind: 'comment', id: said.id }))).toMatchObject({ ok: false, error: 'not_found' });
	});
	it('gets links to anywhere, with what the page said of itself', async () => {
		const { chat } = await start(ada, ['bob']);
		const link = { kind: 'link', url: 'https://youtu.be/dQw4w9WgXcQ', title: ' A song ', description: '', image: null, more: 'x' };
		const { message } = await send(ada, chat.id, 'Listen', refs(link));
		expect(message.refs).toEqual([{ kind: 'link', url: link.url, title: 'A song', description: '', image: null }]);
		for (const wrong of [{ url: 'javascript:alert(1)' }, { url: 'https://a.b/"x' }, { image: 'http://a.b/c.png' }, { title: 'x'.repeat(201) }])
			expect(await send(ada, chat.id, '', refs({ ...link, ...wrong })), JSON.stringify(wrong)).toMatchObject({ ok: false });
	});
});
