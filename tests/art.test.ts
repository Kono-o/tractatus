import { describe, expect, it } from 'vitest';
import { cloth, fit } from '../src/lib/cloth';
import { marble } from '../src/lib/marble';
import { matrix } from '../src/lib/matrix';

const titles = Array.from({ length: 400 }, (_, i) => `Book ${i} ${'é漢x'.repeat(i % 7)}`);

describe('cloth', () => {
	it('binds every title, always the same way', () => {
		for (const title of ['', 'The Great Gatsby', ...titles]) {
			expect(cloth(title).paper).toMatch(/^#[0-9a-f]{6}$/);
			expect(cloth(title)).toEqual(cloth(title));
		}
	});
	it('uses all its colours', () => expect(new Set(titles.map((t) => cloth(t).paper)).size).toBe(10));
	it('sets long words smaller', () => {
		expect(fit('Dune')).toBe(0.13);
		expect(fit('Frankenstein')).toBeLessThan(0.13);
		expect(fit('')).toBe(0.13);
	});
});

describe('marble', () => {
	it('gives each seed its own sheet, and the same one every time', () => {
		expect(new Set(titles.map((t) => JSON.stringify(marble(t)))).size).toBe(titles.length);
		expect(marble('ada')).toEqual(marble('ada'));
	});
	it('draws only numbers', () => {
		for (const title of titles.slice(0, 60)) for (const ratio of [1, 3]) expect(JSON.stringify(marble(title, { ratio }))).not.toMatch(/NaN|Infinity/);
	});
});

describe('matrix', () => {
	it('is cut the same way every time, and differently for everyone', () => {
		expect(matrix('ada')).toEqual(matrix('ada'));
		expect(new Set(titles.map((t) => matrix(t).gaps)).size).toBe(titles.length);
	});
	it('stays small enough to be in a page many times over', () => {
		for (const title of titles.slice(0, 60)) {
			const small = JSON.stringify(matrix(title, { across: 6 }));
			expect(small).not.toMatch(/NaN|Infinity/);
			expect(small.length).toBeLessThan(2000);
		}
	});
});
