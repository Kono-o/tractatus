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
