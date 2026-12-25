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
		expect(new Set(titles.map((t) => matrix(t).light)).size).toBe(titles.length);
	});
	it('is squares of one size, evenly spaced', () => {
		for (const options of [{ across: 6 }, { across: 9, ratio: 6 }, { across: 12, ratio: 1280 / 560 }]) {
			const { light, bright, dark, gap } = matrix('ada', options);
			const cells = [...(light + bright + dark).matchAll(/M(\S+) (\S+)h(\S+)v(\S+)h/g)].map((m) => m.slice(1).map(Number));
			const pitch = 100 / options.across;
			for (const [x, y, w, h] of cells) {
				expect(w).toBe(h);
				expect(w + gap).toBeCloseTo(pitch, 1);
				for (const [at, first] of [[x, cells[0][0]], [y, cells[0][1]]]) expect(Math.abs((at - first) / pitch - Math.round((at - first) / pitch))).toBeLessThan(0.01);
			}
		}
	});
	it('stays small enough to be in a page many times over', () => {
		for (const title of titles.slice(0, 60)) {
			const small = JSON.stringify(matrix(title, { across: 6 }));
			expect(small).not.toMatch(/NaN|Infinity/);
			expect(small.length).toBeLessThan(2000);
		}
	});
});
