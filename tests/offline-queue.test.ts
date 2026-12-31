import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { net } from '../src/lib/offline/net.svelte';
import { answers, waiting, type Kept, type Waiting } from '../src/lib/offline/store';

vi.mock('../src/lib/offline/store', () => ({
	answers: { get: vi.fn(), of: vi.fn(), put: vi.fn(), tidy: vi.fn() },
	waiting: { of: vi.fn(), put: vi.fn(), still: vi.fn(), settle: vi.fn() }
}));

const offline = net.between(async () => { throw new Error('unexpected request'); }, true);
const bookmark = (id: string, on = true) => offline('set_bookmark', { p_id: id, p_on: on });
let social: Kept;
beforeEach(async () => {
	vi.resetAllMocks();
	vi.stubGlobal('navigator', { onLine: false });
	social = { reader: 'a', fn: 'my_social', at: 1, args: '{}', body: { saved: [] } };
	vi.mocked(answers.of).mockImplementation(async () => [structuredClone(social)]);
	vi.mocked(answers.put).mockImplementation(async (row) => { social = row; return 'ok'; });
	vi.mocked(waiting.of).mockResolvedValue([]);
	vi.mocked(waiting.put).mockResolvedValue(true);
	await net.follow('a');
});
afterEach(async () => {
	await net.follow(null);
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

it('keeps both bookmarks when two offline writes share a cached profile', async () => {
	await Promise.all([bookmark('one'), bookmark('two')]);
	expect(social.body).toEqual({ saved: ['one', 'two'] });
	expect(net.waiting.map(entry => entry.key)).toEqual(['saved:one', 'saved:two']);
});

it('orders replacements even within the same millisecond', async () => {
	vi.useFakeTimers();
	await Promise.all([bookmark('one'), bookmark('one', false)]);
	const [[first], [last]] = vi.mocked(waiting.put).mock.calls;
	expect(last.at).toBeGreaterThan(first.at);
	expect(net.waiting).toEqual([last]);
	expect(social.body).toEqual({ saved: [] });
});

it('finishes restoring the previous queue before accepting new edits', async () => {
	const old = { key: 'saved:old', reader: 'b', at: 1 } as Waiting;
	let release!: (entries: Waiting[]) => void;
	vi.mocked(waiting.of).mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
	const restoring = net.follow('b');
	const edit = bookmark('new');
	await Promise.resolve();
	release([old]);
	await Promise.all([restoring, edit]);
	expect(net.waiting.map(entry => entry.key)).toEqual(['saved:old', 'saved:new']);
});

it('keeps a durable change visible when a damaged cached profile cannot be patched', async () => {
	social.body = { saved: 5 };
	await expect(bookmark('one')).resolves.toMatchObject({ ok: true });
	expect(net.waiting).toHaveLength(1);
});

it('rejects stale reads even after the original account signs back in', async () => {
	vi.stubGlobal('navigator', { onLine: true });
	let release!: () => void;
	const rpc = net.between(() => new Promise(resolve => { release = () => resolve(null as never); }), true);
	const pending = rpc('my_social');
	await net.follow(null);
	await net.follow('a');
	release();
	await expect(pending).rejects.toMatchObject({ kind: 'unauthorized' });
	expect(answers.put).not.toHaveBeenCalled();
});

it('opens a first save offline with subsequent metadata and visibility changes', async () => {
	let saved: Kept | null = null;
	vi.mocked(answers.get).mockImplementation(async () => saved);
	vi.mocked(answers.put).mockImplementation(async row => { saved = row; return 'ok'; });
	const device = { onLine: true };
	vi.stubGlobal('navigator', device);
	const call = vi.fn().mockResolvedValueOnce({ ok: true, id: 'draft', rev: 0, title: 'First', isPublic: false })
		.mockResolvedValueOnce({ ok: true, tags: ['ideas'], summary: 'Short' })
		.mockResolvedValueOnce({ ok: true, id: 'draft', isPublic: true, rev: 1 })
		.mockResolvedValueOnce({ ok: true, id: 'draft' });
	const rpc = net.between(call, true);
	await rpc('save_essay', { p_client_id: 'draft', p_content: 'Words' });
	await rpc('save_essay_details', { p_id: 'draft' });
	await rpc('set_essay_visibility', { p_id: 'draft' });
	device.onLine = false;
	await expect(rpc('get_own_essay', { p_id: 'draft' })).resolves.toEqual({
		id: 'draft', title: 'First', rev: 1, isPublic: true, content: 'Words', tags: ['ideas'], summary: 'Short'
	});
	expect(answers.get).toHaveBeenCalledWith('a', 'get_own_essay', '{"p_id":"draft"}');
	device.onLine = true;
	await rpc('delete_essay', { p_id: 'draft' });
	device.onLine = false;
	await expect(rpc('get_own_essay', { p_id: 'draft' })).resolves.toBeNull();
});

function cachedChats() {
	const rows: Kept[] = [
		{ reader: 'a', fn: 'get_chat', args: '{"p_id":"chat"}', at: 1, body: { items: [{ id: 'new', createdAt: '3' }], nextCursor: 'older' } },
		{ reader: 'a', fn: 'get_chat', args: '{"p_id":"chat","p_cursor":"older"}', at: 1, body: {
			items: [{ id: 'old', createdAt: '1' }, { id: 'reply', createdAt: '2', reply: { id: 'old', body: 'private', what: 'book' } }]
		} },
		{ reader: 'a', fn: 'my_chats', args: '{}', at: 1, body: { items: [{ id: 'chat' }, { id: 'other' }] } },
		{ reader: 'a', fn: 'get_chat', args: '{"p_id":"other"}', at: 1, body: { items: [] } }
	];
	vi.mocked(answers.of).mockImplementation(async (_, fn) => rows.filter(row => row.fn === fn));
	vi.mocked(answers.get).mockImplementation(async (_, fn, args) => rows.find(row => row.fn === fn && row.args === args) ?? null);
	vi.mocked(answers.put).mockImplementation(async row => {
		const index = rows.findIndex(entry => entry.fn === row.fn && entry.args === row.args);
		rows[index] = row;
		return 'ok';
	});
	return rows;
}

it('scrubs an unsent message and its quotes from older offline pages', async () => {
	const rows = cachedChats();
	const device = { onLine: true };
	vi.stubGlobal('navigator', device);
	const rpc = net.between(vi.fn().mockResolvedValue({ items: [{ id: 'old', deleted: true }, { id: 'latest', createdAt: '4' }] }), true);
	await rpc('get_chat', { p_id: 'chat', p_since: '3' });
	device.onLine = false;
	await expect(rpc('get_chat', { p_id: 'chat', p_cursor: 'older' })).resolves.toMatchObject({
		items: [{ id: 'reply', reply: { body: '', what: null, deleted: true } }]
	});
	expect(rows[0].body).toMatchObject({ nextCursor: 'older', items: [{ id: 'new' }, { id: 'latest' }] });
});

it('clears the inbox preview and all cached pages on leaving, even with an earlier fetch pending', async () => {
	const rows = cachedChats();
	const device = { onLine: true };
	vi.stubGlobal('navigator', device);
	let release!: () => void;
	const call = vi.fn().mockReturnValueOnce(new Promise(resolve => { release = () => resolve({ items: [{ id: 'stale' }] }); }))
		.mockResolvedValueOnce({ ok: true });
	const rpc = net.between(call, true);
	const stale = rpc('get_chat', { p_id: 'chat' });
	await rpc('leave_chat', { p_chat: 'chat' });
	release();
	await stale;
	device.onLine = false;
	await expect(rpc('get_chat', { p_id: 'chat' })).resolves.toBeNull();
	expect(rows[1].body).toBeNull();
	expect(rows[2].body).toEqual({ items: [{ id: 'other' }] });
	expect(rows[3].body).toEqual({ items: [] });
});
