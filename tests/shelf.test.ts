import { describe, expect, it } from 'vitest';
import { shelve } from '../src/lib/shelf';
import { ACROSS, DOWN, dress, lettering, skinFrom, skinOf } from '../src/lib/spine';
import { luminance } from '../src/lib/light';

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const contrast = (a: string, b: string) => {
	const [x, y] = [luminance(rgb(a)), luminance(rgb(b))].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
};
/** A cover in one colour, with a square of another in the middle of it. */
const cover = (paper: number[], square: number[]) => Array.from({ length: ACROSS * DOWN }, (_, i) => {
	const [x, y] = [i % ACROSS, Math.floor(i / ACROSS)];
	return [...(x > 7 && x < 17 && y > 9 && y < 25 ? square : paper), 255];
}).flat();

describe('the back of a book', () => {
	it('is made of the edge of its cover, and lettered so that it can be read', () => {
		const pairs = [[[20, 30, 90], [250, 200, 40]], [[250, 250, 250], [200, 20, 30]], [[120, 120, 120], [130, 120, 120]], [[0, 0, 0], [0, 0, 0]], [[255, 210, 60], [255, 240, 200]]];
		for (const [paper, square] of pairs) {
			const skin = skinFrom(cover(paper, square));
			expect(rgb(skin.paper)).toEqual(paper);
			expect(contrast(skin.paper, skin.ink), String(paper)).toBeGreaterThan(4);
			expect(contrast(skin.band, skin.print), String(paper)).toBeGreaterThan(4);
		}
		expect(rgb(skinFrom(cover(pairs[0][0], pairs[0][1])).band)).toEqual(pairs[0][1]);
	});
	it('is the same each time, and not the same for all', () => {
		expect(dress('Ethics')).toEqual(dress('Ethics'));
		expect(skinOf('Ethics')).toEqual(skinOf('Ethics'));
		const titles = Array.from({ length: 60 }, (_, i) => `Book number ${i}`);
		expect(new Set(titles.map((t) => dress(t).look)).size).toBe(4);
		for (const title of titles) expect(dress(title).tall).toBeGreaterThanOrEqual(0.8);
	});
	it('says as much of the title as fits', () => {
		expect(lettering('Meditations: A New Translation')).toBe('Meditations');
		expect(lettering('...trotzdem Ja zum Leben sagen')).toBe('trotzdem Ja zum Leben sagen');
		expect(lettering('The World as Will and Representation', 20)).toBe('The World as Will');
		expect(lettering(': a colon')).not.toBe('');
	});
});

describe('a shelf', () => {
	const books = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Book ${i}`, pageCount: 90 + ((i * 137) % 800) }));
	it('has every book on it once, in order, side by side and within its ends', () => {
		for (const n of [1, 3, 14, 60, 400]) for (const w of [280, 900]) for (const options of [{}, { high: 140 }, { rows: 1, centred: true }, { faced: (_: unknown, i: number) => i % 9 === 4 }]) {
			const { rows, high } = shelve(books(n), w, 420, options);
			expect(rows.flat().map(({ book }) => book.title)).toEqual(books(n).map(({ title }) => title));
			for (const row of rows) row.forEach((place, i) => {
				const at = `${n} on ${w} ${JSON.stringify(options)}`;
				expect(place.x, at).toBeGreaterThanOrEqual(-0.01);
				expect(place.x + place.w, at).toBeLessThanOrEqual(w + 0.01);
				expect(place.h, at).toBeLessThanOrEqual(high + 0.01);
				if (i) expect(place.x, at).toBeGreaterThanOrEqual(row[i - 1].x + row[i - 1].w - 0.01);
			});
		}
	});
});
