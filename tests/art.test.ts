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
		expect(new Set(titles.map((t) => marble(t).draw('a'))).size).toBe(titles.length);
		expect(marble('ada', { ratio: 2 }).draw('a')).toBe(marble('ada', { ratio: 2 }).draw('a'));
	});
	it('draws only numbers', () => {
		for (const title of titles.slice(0, 60)) for (const ratio of [1, 3]) expect(marble(title, { ratio }).draw('a')).not.toMatch(/NaN|Infinity/);
	});
});

describe('matrix', () => {
	it('is cut the same way every time, and differently for everyone', () => {
		expect(matrix('ada', { across: 7 }).draw('a')).toBe(matrix('ada', { across: 7 }).draw('a'));
		expect(new Set(titles.map((t) => matrix(t).draw('a'))).size).toBe(titles.length);
	});
	it('is evenly spaced, with more room between cells than in them', () => {
		for (const options of [{ across: 9 }, { across: 16, ratio: 6 }, { across: 20, ratio: 1280 / 560 }]) {
			const { cells, pitch, side } = matrix('ada', options);
			const all = [...cells.light, ...cells.bright, ...cells.dark];
			expect(pitch).toBe(100 / options.across);
			expect(side).toBeLessThan(pitch / 2);
			for (const cell of all) for (const axis of [0, 1]) expect(Math.abs((((cell[axis] - all[0][axis]) / pitch + 1000.5) % 1) - 0.5)).toBeLessThan(0.001);
		}
	});
	it('stays small enough to be in a page many times over', () => {
		for (const title of titles.slice(0, 60)) {
			const small = matrix(title, { across: 9 }).draw('a');
			expect(small).not.toMatch(/NaN|Infinity/);
			expect(small.length).toBeLessThan(2000);
		}
	});
});
