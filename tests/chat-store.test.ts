// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { chats, type Sending } from '../src/lib/stores/chats.svelte';
import { keepUnsent, unsentIn } from '../src/lib/offline/unsent';

const api = vi.hoisted(() => ({
	auth: { userId: 'a' },
	sendMessage: vi.fn(), readChat: vi.fn(), getChat: vi.fn(), myChats: vi.fn()
}));
vi.mock('$lib/api/auth.svelte', () => api);
vi.mock('$lib/api/queries', () => api);
vi.mock('$lib/api/mutations', () => api);
vi.mock('$lib/offline/net.svelte', () => ({ net: { online: true } }));
vi.mock('$lib/stores/push.svelte', () => ({ push: { clear: vi.fn() } }));
vi.mock('$lib/stores/social.svelte', () => ({ social: { load: vi.fn() } }));
vi.mock('$lib/refs', () => ({ asInput: vi.fn() }));

const message = (id: string) => ({ id, body: id, refs: [], author: { username: 'a' }, createdAt: id });
const queue = () => unsentIn<Sending>('a', 'chat').map(m => m.id);

beforeEach(() => {
	chats.follow(null);
	api.auth.userId = 'a';
	localStorage.clear();
	vi.resetAllMocks();
});

it('resumes a chat-only queue on launch and keeps the unacknowledged tail through a restart', async () => {
	keepUnsent('a', 'chat', ['1', '2'].map(id => ({ ...message(id), late: {}, held: true })));
	api.sendMessage.mockResolvedValueOnce({ ok: true, message: message('1') })
		.mockReturnValueOnce(new Promise(() => {}));
	chats.follow('a');
	await vi.waitFor(() => expect(api.sendMessage).toHaveBeenCalledTimes(2));
	expect(queue()).toEqual(['2']);
	chats.follow(null);
	api.sendMessage.mockResolvedValueOnce({ ok: true, message: message('2') });
	chats.follow('a');
	await vi.waitFor(() => expect(queue()).toEqual([]));
	expect(api.sendMessage.mock.calls.map(call => call[1])).toEqual(['1', '2', '2']);
});

it('ignores a late page of conversations from a previous account', async () => {
	chats.follow('a');
	chats.next = 'older';
	api.myChats.mockResolvedValue({ items: [{ id: 'private' }], hasMore: true, nextCursor: 'more' });
	const pending = chats.more();
	chats.follow('b');
	await pending;
	expect(chats.items).toEqual([]);
	expect(chats.next).toBeNull();
});

it('does not mark a conversation read when refreshed in the background', async () => {
	chats.follow('a');
	api.getChat.mockResolvedValue({ items: [message('1')], chat: { id: 'chat', unread: 1 }, at: 'now' });
	await chats.talk('chat').refresh();
	expect(api.readChat).not.toHaveBeenCalled();
});

it('removes quotes and the active reply when another reader unsends a message', async () => {
	chats.follow('a');
	const talk = chats.talk('chat');
	const page = { chat: { id: 'chat', unread: 0 }, at: 'now' };
	api.getChat.mockResolvedValueOnce({ ...page, items: [message('1'), { ...message('2'), reply: { id: '1', body: 'private', what: 'book' } }] })
		.mockResolvedValueOnce({ ...page, items: [{ ...message('1'), deleted: true }] });
	await talk.refresh();
	talk.answering = talk.messages[0];
	await talk.refresh();
	expect(talk.answering).toBeNull();
	expect(talk.messages).toHaveLength(1);
	expect(talk.messages[0].reply).toMatchObject({ body: '', what: null, deleted: true });
});

it('coalesces pushes during an open conversation refresh and immediately reads the next snapshot', async () => {
	chats.follow('a');
	const talk = chats.talk('chat');
	const page = { chat: { id: 'chat', unread: 0 }, at: 'one', items: [message('1')] };
	api.getChat.mockResolvedValueOnce(page).mockResolvedValueOnce({ ...page, at: 'two', items: [message('2')] });
	const first = talk.refresh();
	chats.heard('/messages/chat?at=2', '/messages/chat');
	chats.heard('/messages/chat', '/messages/chat');
	await first;
	expect(api.getChat).toHaveBeenCalledTimes(2);
	expect(api.getChat).toHaveBeenLastCalledWith('chat', { since: 'one' });
	expect(talk.messages.map(({ id }) => id)).toEqual(['1', '2']);
});

it('does not let an old inbox response replace the current list', async () => {
	chats.follow('a');
	let finish!: (page: unknown) => void;
	api.myChats.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
		.mockResolvedValueOnce({ items: [{ id: 'new' }] });
	const stale = chats.load();
	await chats.load();
	finish({ items: [{ id: 'old' }] });
	await stale;
	expect(chats.items.map(({ id }) => id)).toEqual(['new']);
});

it('keeps the valid part of a damaged message queue and sends each id once', async () => {
	localStorage.setItem('tractatus:unsent:a:chat', JSON.stringify([null, {}, message('1'), message('1'), { ...message('2'), refs: [null] }]));
	api.sendMessage.mockResolvedValueOnce({ ok: true, message: message('1') });
	chats.follow('a');
	await vi.waitFor(() => expect(queue()).toEqual([]));
	expect(api.sendMessage).toHaveBeenCalledOnce();
});

it('ignores an inbox snapshot taken before a conversation was dropped', async () => {
	chats.follow('a');
	api.myChats.mockResolvedValueOnce({ items: [{ id: 'chat' }] });
	await chats.load();
	let finish!: (page: unknown) => void;
	api.myChats.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
	const stale = chats.load();
	chats.drop('chat');
	finish({ items: [{ id: 'chat' }] });
	await stale;
	expect(chats.items).toEqual([]);
	expect(chats.status).toBe('ready');
});

it('keeps newer reactions and removes unsent quotes when history arrives late', async () => {
	chats.follow('a');
	const talk = chats.talk('chat');
	const page = { chat: { id: 'chat', unread: 0 }, at: 'one', items: [message('3')], nextCursor: 'older', hasMore: true };
	let finish!: (page: unknown) => void;
	api.getChat.mockResolvedValueOnce(page)
		.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
		.mockResolvedValueOnce({ ...page, items: [{ ...message('1'), deleted: true }, { ...message('3'), likes: ['b'] }] });
	await talk.refresh();
	const loading = talk.older();
	await talk.refresh();
	finish({ ...page, items: [message('1'), { ...message('2'), reply: { id: '1', body: 'gone' } }, message('3')] });
	await loading;
	expect(talk.messages.map(m => m.id)).toEqual(['2', '3']);
	expect(talk.messages[0].reply).toMatchObject({ body: '', deleted: true });
	expect(talk.messages[1].likes).toEqual(['b']);
	expect(talk.hasMore).toBe(false);
});

it('requires the current message to be viewed and ignores a stale receipt after new mail', async () => {
	chats.follow('a');
	const talk = chats.talk('chat');
	const page = { chat: { id: 'chat', unread: 1 }, at: 'now' };
	api.getChat.mockResolvedValueOnce({ ...page, items: [message('1')] })
		.mockResolvedValueOnce({ ...page, items: [message('2')] });
	let finish!: (result: { ok: boolean }) => void;
	api.readChat.mockReturnValueOnce(new Promise(resolve => { finish = resolve; })).mockResolvedValue({ ok: true });
	const stop = talk.watch();
	try {
		await talk.refresh();
		expect(api.readChat).not.toHaveBeenCalled();
		talk.viewed('1');
		await talk.refresh();
		finish({ ok: true });
		await Promise.resolve();
		expect(talk.chat?.unread).toBe(1);
		talk.viewed('1');
		expect(api.readChat).toHaveBeenCalledTimes(1);
		talk.viewed('2');
		await vi.waitFor(() => expect(talk.chat?.unread).toBe(0));
		expect(api.readChat).toHaveBeenLastCalledWith('chat', '2');
	} finally { stop(); }
});
