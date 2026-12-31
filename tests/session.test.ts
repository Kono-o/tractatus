import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EssaySession, type CopyStore, type LocalCopy } from '../src/lib/editor/session.svelte';
import type { OwnEssay, SaveEssayResult } from '../src/lib/api/schema';
import type { EssayWrite } from '../src/lib/api/mutations';
import { ApiError } from '../src/lib/api/errors';

/** The server's side of save_essay, in memory. */
function server(row?: Partial<OwnEssay>) {
	const state = { title: '', content: '', rev: 0, isPublic: false, exists: Boolean(row), ...row };
	const calls: EssayWrite[] = [];
	let gate: Promise<void> | null = null;
	let fail: Error | null = null;
	const save = vi.fn(async (w: EssayWrite): Promise<SaveEssayResult> => {
		calls.push(w);
		if (gate) await gate;
		if (fail) throw fail;
		if (state.exists && w.expectedRev != null && w.expectedRev !== state.rev) {
			return { ok: false, error: 'conflict', message: 'changed', serverRev: state.rev, serverUpdatedAt: 'now', serverTitle: state.title, serverContent: state.content };
		}
		state.rev = state.exists ? state.rev + 1 : 0;
		state.exists = true;
		Object.assign(state, { title: w.title.trim(), content: w.content, isPublic: w.isPublic ?? state.isPublic });
		return { ok: true, id: w.id, slug: 's', title: state.title, excerpt: '', wordCount: 1, rev: state.rev, isPublic: state.isPublic, publishedAt: null, createdAt: '', updatedAt: '' };
	});
	return {
		state, calls, save,
		hold() {
			let release!: () => void;
			gate = new Promise((r) => (release = r));
			return () => { gate = null; release(); };
		},
		failWith(e: Error | null) { fail = e; }
	};
}
function copies(initial?: LocalCopy): CopyStore & { map: Map<string, LocalCopy> } {
	const map = new Map(initial ? [[initial.id, initial]] : []);
	return { map, read: (id) => map.get(id) ?? null, write: (c) => (map.set(c.id, c), true), clear: (id) => void map.delete(id) };
}
const essay = (over: Partial<OwnEssay> = {}): OwnEssay => ({
	id: 'e1', slug: 's', title: 'T', content: 'body', isPublic: false, rev: 3, wordCount: 1, publishedAt: null, createdAt: '', updatedAt: '', ...over
});

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('EssaySession', () => {
	it('creates once, after a pause, and not for an empty page', async () => {
		const s = server();
		const onCreated = vi.fn();
		const session = new EssaySession({ id: 'new1' }, { save: s.save, copies: copies(), onCreated });
		session.edit({ title: ' ' });
		await vi.advanceTimersByTimeAsync(5000);
		expect(s.calls).toHaveLength(0);
		session.edit({ title: 'He' });
		session.edit({ title: 'Hello' });
		await vi.advanceTimersByTimeAsync(5000);
		expect(s.calls).toHaveLength(1);
		expect(s.calls[0]).toMatchObject({ id: 'new1', exists: false, title: 'Hello' });
		expect(onCreated).toHaveBeenCalledOnce();
		expect(session.status).toBe('saved');
	});

	it('keeps what was typed during a save and sends it next, without a false conflict', async () => {
		const s = server(essay());
		const store = copies();
		const session = new EssaySession(essay(), { save: s.save, copies: store });
		const release = s.hold();
		session.edit({ content: 'one' });
		await vi.advanceTimersByTimeAsync(1500);
		expect(session.status).toBe('saving');
		session.edit({ content: 'one two' });
		release();
		await vi.advanceTimersByTimeAsync(0);
		expect(session.content).toBe('one two');
		expect(session.dirty).toBe(true);
		expect(store.map.get('e1')?.content).toBe('one two');
		await vi.advanceTimersByTimeAsync(1500);
		expect(s.state.content).toBe('one two');
		expect(session.conflict).toBeNull();
		expect(store.map.size).toBe(0);
	});

	it('leaves another tab’s device copy intact when a slow save completes', async () => {
		const s = server(essay());
		const store = copies();
		const session = new EssaySession(essay(), { save: s.save, copies: store });
		const release = s.hold();
		session.edit({ content: 'first tab' });
		const saving = session.save();
		store.write({ id: 'e1', title: 'T', content: 'second tab', rev: 3, at: Date.now() });
		release();
		await saving;
		expect(store.read('e1')?.content).toBe('second tab');
	});

	it('never overlaps saves', async () => {
		const s = server(essay());
		const session = new EssaySession(essay(), { save: s.save, copies: copies() });
		const release = s.hold();
		session.edit({ content: 'a' });
		const first = session.save();
		session.edit({ content: 'b' });
		const second = session.save({ isPublic: true });
		await vi.advanceTimersByTimeAsync(0);
		expect(s.calls).toHaveLength(1);
		release();
		expect(await first).toBe(true);
		expect(await second).toBe(true);
		expect(s.calls[1]).toMatchObject({ content: 'b', expectedRev: 4, isPublic: true });
		expect(session.isPublic).toBe(true);
	});

	it('stops at a conflict and applies the choice', async () => {
		for (const choice of ['mine', 'theirs'] as const) {
			const s = server(essay({ rev: 5, content: 'theirs' }));
			const session = new EssaySession(essay(), { save: s.save, copies: copies() });
			session.edit({ content: 'mine' });
			expect(await session.save()).toBe(false);
			expect(session.status).toBe('conflict');
			session.edit({ content: 'mine!' });
			await vi.advanceTimersByTimeAsync(60_000);
			expect(s.state.content).toBe('theirs');
			await session.resolve(choice);
			expect(s.state.content).toBe(choice === 'mine' ? 'mine!' : 'theirs');
			expect(session.content).toBe(s.state.content);
			expect(session.status).toBe('saved');
		}
	});

	it('knows its own words again when the answer to a save was lost', async () => {
		const s = server(essay());
		const deps = {
			copies: copies(),
			save: async (w: EssayWrite) => {
				const answer = await s.save(w);
				if (s.calls.length === 1) throw new ApiError('offline');
				return answer;
			}
		};
		const session = new EssaySession(essay(), deps);
		session.edit({ content: 'one' });
		await vi.advanceTimersByTimeAsync(1500);
		expect(session.status).toBe('offline');
		session.edit({ content: 'one, two' });
		await vi.advanceTimersByTimeAsync(1500);
		expect(session.conflict).toBeNull();
		expect(session.status).toBe('saved');
		expect(s.state.content).toBe('one, two');
	});

	it('does not publish later text when the server accepted Publish but its reply was lost', async () => {
		const s = server(essay());
		const store = copies();
		const session = new EssaySession(essay(), {
			copies: store,
			save: async (write) => {
				const result = await s.save(write);
				if (s.calls.length === 1) throw new ApiError('offline');
				return result;
			}
		});
		expect(await session.save({ isPublic: true })).toBe(false);
		session.edit({ content: 'private' });
		await vi.advanceTimersByTimeAsync(60_000);
		await session.save();
		expect(s.state.content).toBe('body');
		expect(store.map.get('e1')?.content).toBe('private');
		expect(await session.save({ isPublic: true })).toBe(true);
		expect(s.state.content).toBe('private');
		expect(session.publicationUnknown).toBe(false);
	});

	it('retries by itself after going offline', async () => {
		const s = server(essay());
		const session = new EssaySession(essay(), { save: s.save, copies: copies() });
		s.failWith(new ApiError('offline'));
		session.edit({ content: 'x' });
		await vi.advanceTimersByTimeAsync(1500);
		expect(session.status).toBe('offline');
		s.failWith(null);
		await vi.advanceTimersByTimeAsync(15_000);
		expect(s.state.content).toBe('x');
		expect(session.status).toBe('saved');
	});

	it('does not push edits to a published essay until asked', async () => {
		const s = server(essay({ isPublic: true }));
		const store = copies();
		const session = new EssaySession(essay({ isPublic: true }), { save: s.save, copies: store });
		session.edit({ content: 'half a sent' });
		await vi.advanceTimersByTimeAsync(60_000);
		await session.close();
		expect(s.calls).toHaveLength(0);
		expect(store.map.get('e1')?.content).toBe('half a sent');
	});

	it('keeps later typing private when autosave and close race with publication', async () => {
		const s = server(essay());
		const store = copies();
		const session = new EssaySession(essay(), { save: s.save, copies: store });
		const release = s.hold();
		session.edit({ content: 'published' });
		const publishing = session.save({ isPublic: true });
		session.edit({ content: 'unfinished' });
		await vi.advanceTimersByTimeAsync(1500);
		const closing = session.close();
		release();
		await Promise.all([publishing, closing]);
		expect(s.state.content).toBe('published');
		expect(s.calls).toHaveLength(1);
		expect(store.map.get('e1')?.content).toBe('unfinished');
	});

	it('flushes an undo made during a draft save even if it matches the previous revision', async () => {
		const s = server(essay());
		const store = copies();
		const session = new EssaySession(essay(), { save: s.save, copies: store });
		const release = s.hold();
		session.edit({ content: 'temporary' });
		const saving = session.save();
		session.edit({ content: 'body' });
		expect(store.map.get('e1')?.content).toBe('body');
		const closing = session.close();
		release();
		await Promise.all([saving, closing]);
		expect(s.state.content).toBe('body');
		expect(store.map.size).toBe(0);
	});

	it('restores device copies, and asks when the server moved on', () => {
		const copy: LocalCopy = { id: 'e1', title: 'T', content: 'unsent', rev: 3, at: 1 };
		const same = new EssaySession(essay(), { save: server().save, copies: copies(copy) });
		expect(same.content).toBe('unsent');
		expect(same.recovered).not.toBeNull();
		same.settleRecovered('server');
		expect(same.content).toBe('body');

		const moved = new EssaySession(essay({ rev: 9 }), { save: server().save, copies: copies(copy) });
		expect(moved.content).toBe('body');
		expect(moved.recovered?.content).toBe('unsent');
		const version = moved.contentVersion;
		moved.settleRecovered('device');
		expect(moved.content).toBe('unsent');
		expect(moved.contentVersion).toBeGreaterThan(version);
	});

	it('keeps a failed publish private', async () => {
		const s = server(essay());
		const session = new EssaySession(essay(), { save: s.save, copies: copies() });
		s.failWith(new ApiError('server'));
		expect(await session.save({ isPublic: true })).toBe(false);
		expect(session.isPublic).toBe(false);
	});

	it('flushes a draft on the way out', async () => {
		const s = server(essay());
		const session = new EssaySession(essay(), { save: s.save, copies: copies() });
		session.edit({ content: 'last words' });
		await session.close();
		expect(s.state.content).toBe('last words');
	});
});

it('waits for a pending create before deleting and prevents queued saves from recreating the draft', async () => {
	const s = server();
	const store = copies();
	const session = new EssaySession({ id: 'e1' }, { save: s.save, copies: store });
	const release = s.hold();
	session.edit({ content: 'first' });
	const creating = session.save();
	session.edit({ content: 'second' });
	const queued = session.save();
	const erase = vi.fn(async () => { s.state.exists = false; });
	const removing = session.remove(erase);
	expect(erase).not.toHaveBeenCalled();
	release();
	await Promise.all([creating, queued, removing]);
	await vi.advanceTimersByTimeAsync(5000);
	expect(erase).toHaveBeenCalledWith('e1');
	expect(s.calls).toHaveLength(1);
	expect(s.state.exists).toBe(false);
	expect(store.map.size).toBe(0);
});

it('resumes autosave after deletion fails and keeps the local copy until saved', async () => {
	const s = server(essay());
	const store = copies();
	const session = new EssaySession(essay(), { save: s.save, copies: store });
	session.edit({ content: 'work' });
	await expect(session.remove(async () => { throw new Error('offline'); })).rejects.toThrow('offline');
	expect(store.read('e1')?.content).toBe('work');
	await vi.advanceTimersByTimeAsync(1500);
	expect(s.state.content).toBe('work');
});

it('checks the server when deleting a new essay after losing the first response', async () => {
	const session = new EssaySession({ id: 'e1' }, { save: async () => { throw new ApiError('offline'); }, copies: copies() });
	session.edit({ content: 'work' });
	await session.save();
	const erase = vi.fn(async () => {});
	await session.remove(erase);
	expect(erase).toHaveBeenCalledWith('e1');
});

it('reports a failed first cover and retries it without rewriting the text', async () => {
	const s = server();
	const saveCover = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ ok: true });
	const session = new EssaySession({ id: 'e1' }, { save: s.save, copies: copies(), saveCover });
	const cover = { url: 'https://example.org/book.jpg', x: 50, y: 50 };
	await session.setCover(cover);
	session.edit({ content: 'text' });
	expect(await session.save()).toBe(false);
	expect(session.message).toContain('cover');
	expect(session.cover).toEqual(cover);
	expect(await session.save()).toBe(true);
	expect(session.status).toBe('saved');
	expect(session.message).toBeNull();
	expect(saveCover).toHaveBeenCalledTimes(2);
	expect(s.calls).toHaveLength(1);
});

it('serializes cover changes and rolls back to the last successful choice', async () => {
	let release!: () => void;
	const saveCover = vi.fn().mockReturnValueOnce(new Promise<void>((resolve) => (release = resolve)))
		.mockRejectedValueOnce(new Error('offline'));
	const session = new EssaySession(essay(), { save: server().save, copies: copies(), saveCover });
	const cover = { url: 'https://example.org/book.jpg', x: 50, y: 50 };
	const adding = session.setCover(cover);
	const removing = session.setCover(null);
	expect(saveCover).toHaveBeenCalledOnce();
	release();
	await adding;
	await expect(removing).rejects.toThrow('offline');
	expect(session.cover).toEqual(cover);
});

it('protects an already published essay when an old new-draft address is opened again', async () => {
	const published = essay({ isPublic: true, rev: 0, content: 'published' });
	const s = server(published);
	const session = new EssaySession({ id: published.id }, { save: s.save, copies: copies(), existing: async () => published });
	session.edit({ title: 'Another title', content: 'not public' });
	await vi.advanceTimersByTimeAsync(1500);
	expect(session.status).toBe('conflict');
	expect(session.isPublic).toBe(true);
	expect(s.state.content).toBe('published');
	await session.resolve('theirs');
	session.edit({ content: 'still private' });
	await session.close();
	expect(s.state.content).toBe('published');
});

it('recovers a lost create response before saving the next draft revision', async () => {
	const s = server();
	const session = new EssaySession({ id: 'e1' }, {
		copies: copies(),
		existing: async () => essay(s.state),
		save: async (write) => {
			const result = await s.save(write);
			if (s.calls.length === 1) throw new ApiError('offline');
			return result;
		}
	});
	session.edit({ content: 'one' });
	await session.save();
	session.edit({ content: 'two' });
	expect(await session.save()).toBe(true);
	expect(s.calls.map((write) => write.expectedRev)).toEqual([-1, -1, 0]);
	expect(s.state.content).toBe('two');
});

it('keeps an existing essay and its cover when a pending create collides during deletion', async () => {
	const current = essay({ cover: { url: 'https://example.org/original.jpg', x: 50, y: 50 } });
	const s = server(current);
	const release = s.hold();
	const erase = vi.fn();
	const saveCover = vi.fn();
	const session = new EssaySession({ id: current.id }, { save: s.save, copies: copies(), existing: async () => current, saveCover });
	await session.setCover(null);
	session.edit({ title: 'Local title' });
	const saving = session.save();
	const deleting = session.remove(erase);
	release();
	await saving;
	await expect(deleting).rejects.toThrow('version');
	expect(erase).not.toHaveBeenCalled();
	await session.resolve('theirs');
	await session.save();
	expect(session.cover).toEqual(current.cover);
	expect(saveCover).not.toHaveBeenCalled();
});

it('checks ownership of the words after an unanswered create before erasing', async () => {
	const session = new EssaySession({ id: 'e1' }, {
		save: async () => { throw new ApiError('offline'); },
		existing: async () => essay({ rev: 0 }),
		copies: copies()
	});
	session.edit({ content: 'local' });
	await session.save();
	const erase = vi.fn();
	await expect(session.remove(erase)).rejects.toThrow('Reopen');
	expect(erase).not.toHaveBeenCalled();
});

it('does not recreate a deleted essay on open, edit, or close without consent', async () => {
	const store = copies({ id: 'e1', title: 'Old', content: 'words', rev: 0, at: 1 });
	const s = server();
	const session = new EssaySession({ id: 'e1' }, { save: s.save, copies: store });
	expect(await session.save()).toBe(false);
	session.edit({ content: 'new words' });
	await vi.advanceTimersByTimeAsync(2000);
	await session.close();
	expect(s.calls).toHaveLength(0);
	expect(store.read('e1')?.rev).toBe(0);
	const opened = new EssaySession({ id: 'e1' }, { save: s.save, copies: store });
	expect(await opened.restoreDraft()).toBe(true);
	expect(s.state).toMatchObject({ content: 'new words', isPublic: false });
	expect(store.read('e1')).toBeNull();
});
