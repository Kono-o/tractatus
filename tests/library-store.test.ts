import { expect, it, vi } from 'vitest';
import { diary } from '../src/lib/stores/diary.svelte';
import { shelf } from '../src/lib/stores/shelf.svelte';

const api = vi.hoisted(() => ({ myLogs: vi.fn(), myShelf: vi.fn(), addToShelf: vi.fn() }));
vi.mock('$lib/api/queries', () => api);
vi.mock('$lib/api/mutations', () => api);
vi.mock('$lib/stores/light.svelte', () => ({ light: { swell: vi.fn() } }));
vi.mock('$lib/stores/toasts.svelte', () => ({ toasts: { error: vi.fn() } }));

const book = { bookId: 'OL1W', title: 'Ethics', bookAuthor: null, coverI: null, firstPublishYear: null };

it('waits for the post-import diary and shelf when a previous request is still open', async () => {
	for (const read of [api.myLogs, api.myShelf]) read.mockResolvedValueOnce([]).mockResolvedValueOnce([book]);
	const first = [diary.need('a'), shelf.load('a')];
	await Promise.all([diary.need('a', true), shelf.load('a', true)]);
	expect(diary.of(book.bookId)).toMatchObject(book);
	expect(shelf.has(book.bookId)).toBe(true);
	await Promise.all(first);
	expect(api.myLogs).toHaveBeenCalledTimes(2);
	expect(api.myShelf).toHaveBeenCalledTimes(2);
});

it('a stalled shelf write cannot block the next reader or affect a new session', async () => {
	api.myShelf.mockResolvedValue([]);
	await shelf.load('first');
	let finish!: () => void;
	api.addToShelf.mockReturnValueOnce(new Promise((resolve) => (finish = () => resolve({ ok: false }))));
	const adding = shelf.add(book);
	await shelf.load('second');
	expect(shelf.items).toEqual([]);
	api.myShelf.mockResolvedValueOnce([book]);
	await shelf.load('first');
	finish();
	await adding;
	expect(shelf.items).toEqual([book]);
});
