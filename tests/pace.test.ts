import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

test('malformed timings are ignored and the next write repairs storage', async () => {
	const setItem = vi.fn();
	vi.stubGlobal('localStorage', { getItem: () => '{"search":"oops","book":[500,null,"600",12001,800]}', setItem });
	const { expected, took } = await import('$lib/pace');
	expect(expected('search')).toBe(1800);
	expect(expected('book')).toBe(800);
	took('search', NaN);
	expect(setItem).not.toHaveBeenCalled();
	took('search', 15000);
	expect(JSON.parse(setItem.mock.calls[0][1])).toEqual({ search: [12000], book: [500, 800] });
});

test('timings still work with inaccessible storage', async () => {
	vi.stubGlobal('localStorage', undefined);
	const { expected, took } = await import('$lib/pace');
	took('book', 700);
	expect(expected('book')).toBe(700);
});
