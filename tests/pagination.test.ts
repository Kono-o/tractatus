import { expect, it } from 'vitest';
import { appendPage } from '../src/lib/pagination';

const page = { items: [{ id: 'first' }], hasMore: true, nextCursor: 'two' };
it('keeps overlapping pages unique without mutating the first page', () => {
	const next = appendPage(page, { ...page, items: [...page.items, { id: 'second' }, { id: 'second' }], nextCursor: 'three' });
	expect(next.items.map((item) => item.id)).toEqual(['first', 'second']);
	expect(next.nextCursor).toBe('three');
	expect(page.items).toHaveLength(1);
});

it('stops loading broken cursor pages', () => {
	for (const next of [page, { ...page, nextCursor: null }, { ...page, items: [], nextCursor: 'three' }]) {
		expect(appendPage(page, next)).toMatchObject({ hasMore: false, nextCursor: null });
	}
});
