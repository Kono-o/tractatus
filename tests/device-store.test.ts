// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';

const getPages = vi.hoisted(() => vi.fn());
vi.mock('$lib/api/books', () => ({ MOST_AT_ONCE: 2, normalizeOlid: (id: string) => id, getPages }));

it('isolates invalid device preferences without dropping valid settings', async () => {
	localStorage.setItem('tractatus:prefs', JSON.stringify({ reading: '1.4', buzz: false, spoilers: 'false', motion: 'unknown', start: '/bad' }));
	const { prefs } = await import('../src/lib/stores/prefs.svelte');
	expect(prefs).toMatchObject({ reading: '1.4', buzz: false, spoilers: false, motion: 'lively', start: '/' });
});

it('shares and bounds page lookups across shelves and retries a failed batch', async () => {
	localStorage.setItem('tractatus:pages', JSON.stringify({ OL1W: -1 }));
	const { countPages, pagesOf, counted } = await import('../src/lib/stores/pages.svelte');
	const books = Array.from({ length: 12 }, (_, i) => ({ bookId: `OL${i + 1}W` }));
	let active = 0, peak = 0;
	getPages.mockImplementation(async (_, ids: string[]) => {
		peak = Math.max(peak, ++active);
		await new Promise((resolve) => setTimeout(resolve, 5));
		active--;
		if (ids.includes('OL1W') && getPages.mock.calls.length <= 6) throw new Error('offline');
		return Object.fromEntries(ids.map((id) => [id, 120]));
	});
	await Promise.all([countPages(books), countPages(books)]);
	expect(peak).toBe(3);
	expect(getPages).toHaveBeenCalledTimes(6);
	expect(counted(books)).toBe(false);
	await countPages(books);
	expect(getPages).toHaveBeenCalledTimes(7);
	expect(pagesOf(books[0])).toBe(120);
	expect(counted(books)).toBe(true);
});

it('keeps the text of damaged drafts while ignoring invalid timestamps and mismatched ids', async () => {
	const { unsentDrafts } = await import('../src/lib/editor/copies');
	localStorage.setItem('tractatus:draft:v2:reader:one', JSON.stringify({ id: 'two', at: 1e20, title: 'Draft', content: 'work' }));
	expect(unsentDrafts('reader')).toEqual([{ id: 'one', title: 'Draft', content: 'work', at: 0, rev: null }]);
});
