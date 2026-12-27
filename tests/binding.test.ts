import { describe, expect, it } from 'vitest';
import { bind, furnish } from '../src/lib/binding';
import { cloth } from '../src/lib/cloth';
import { cardHtml } from '../src/lib/markdown/embeds';
import { PRESSED, STAMPS } from '../src/lib/server/drawings';
import css from '../src/lib/tome.css?raw';

const TITLES = Array.from({ length: 600 }, (_, i) => `Remarks on the Philosophy of ${i}`);
const extras = (title: string) => {
	const { corners, spine, press, ribbon, flags } = bind(title);
	return [corners, spine, press, ribbon ?? flags].filter(Boolean).length;
};

describe('how a book is made', () => {
	it('is the same every time, however the title is written', () => {
		expect(bind('Tractatus Logico-Philosophicus')).toEqual(bind('  tractatus logico philosophicus '));
		expect(furnish('Ethics')).toEqual(furnish('Ethics'));
		expect(furnish('Ethics')).not.toEqual(furnish('Emma'));
	});

	it('has something of its own, but never more than two things', () => {
		for (const title of [...TITLES, '', '?!', '純粋理性批判']) {
			expect(extras(title), title).toBeGreaterThan(0);
			expect(extras(title), title).toBeLessThan(3);
		}
	});

	it('is rarely the same as the next one', () => {
		const looks = new Set(TITLES.map((title) => JSON.stringify(furnish(title))));
		expect(looks.size).toBeGreaterThan(TITLES.length * 0.98);
		// Every kind of thing turns up, and none of them on most books.
		for (const kind of ['corners', 'spine', 'press', 'ribbon', 'flags'] as const) {
			const share = TITLES.filter((title) => bind(title)[kind]).length / TITLES.length;
			expect(share, kind).toBeGreaterThan(0.04);
			expect(share, kind).toBeLessThan(0.55);
		}
	});

	it('is drawn in full, on a page and in a link image', () => {
		for (const title of TITLES) {
			const { whole, under, on } = furnish(title);
			for (const name of [whole, ...under, ...on].join(' ').split(' ').filter((one) => one && one !== 'finish-matte')) expect(css, name).toContain(`.${name}`);
			const { press } = bind(title);
			if (press) expect(PRESSED[press.shape], press.shape).toMatch(/^<svg .*<\/svg>$/);
			expect(STAMPS[cloth(title).stamp]).toMatch(/^<svg .*<\/svg>$/);
		}
	});

	it('has corners only on boards, and never on a rounded one', () => {
		for (const { corners, hard, round, spine } of TITLES.map(bind).filter((book) => book.corners)) {
			expect(hard && !round).toBe(true);
			if (spine) expect(spine).toBe(corners);
		}
	});
});

describe('a book inside an essay', () => {
	const card = (title: string, image: string | null) => cardHtml({ href: '/book/OL1W', title, description: 'Somebody', image });

	it('looks as it does everywhere else', () => {
		const html = card('Ethics', 'https://covers.openlibrary.org/b/id/1-M.jpg');
		const { style, on } = furnish('Ethics');
		expect(html).toContain(`style="${style}"`);
		for (const thing of on) expect(html).toContain(`<i class="${thing}"></i>`);
		expect(html).toContain('<img src="https://covers.openlibrary.org/b/id/1-M.jpg"');
	});

	it('is bound in cloth when it has no picture, whatever its title says', () => {
		const html = card('"><script>alert(1)</script>', null);
		expect(html).toContain('class="plain ');
		expect(html).not.toContain('<script>');
	});
});
