import { describe, expect, it } from 'vitest';
import { shelve } from '../src/lib/shelf';
import { openLibraryPages } from '../src/lib/api/books';
import { ACROSS, DOWN, FACES, byline, drawBack, dress, girth, lettering, skinFrom, skinOf } from '../src/lib/spine';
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
		expect(new Set(titles.map((t) => dress(t).look)).size).toBeGreaterThan(8);
		expect(new Set(titles.flatMap((title) => drawBack({ title, author: 'Ada Lovelace', skin: skinOf(title), w: 34, h: 240 }).lines.map(({ face }) => face)))).toEqual(new Set(Object.keys(FACES)));
		for (const title of titles) expect(dress(title).tall).toBeGreaterThanOrEqual(0.8);
	});
	it('says as much of the title as fits', () => {
		expect(lettering('Meditations: A New Translation')).toBe('Meditations');
		expect(lettering('...trotzdem Ja zum Leben sagen')).toBe('trotzdem Ja zum Leben sagen');
		expect(lettering('The World as Will and Representation', 20)).toBe('The World as Will');
		expect(lettering(': a colon')).not.toBe('');
	});
	it('names whoever wrote it, in full or by the last name', () => {
		expect(byline('Bertrand Russell')).toEqual(['Bertrand Russell', 'Russell']);
		expect(byline('Plato')).toEqual(['Plato']);
		expect(byline(null)).toEqual([]);
	});
	const names = ['Plato', 'Ludwig Wittgenstein', 'Maurice Merleau-Ponty', null];
	const titles = ['It', 'Ethics', 'Ways of Seeing', 'Bemerkungen über die Farben', 'The Structure of Scientific Revolutions', 'Fragments of an Anarchist Anthropology', 'Donaudampfschifffahrtsgesellschaft', 'Воля к власти', '論語', ...Array.from({ length: 60 }, (_, i) => `The ${i % 3 ? 'Life' : 'Philosophy'} of ${i}`)];
	it('has nothing on it that is cut off, too small or over something else', () => {
		for (const title of titles) for (const author of names) for (const [w, h] of [[5, 60], [12, 130], [19, 140], [34, 140], [48, 330], [90, 300]]) for (const pictured of [true, false]) for (const flat of [true, false]) {
			const { lines } = drawBack({ title, author, skin: skinOf(title), pictured, w, h, flat });
			const at = JSON.stringify({ title, author, w, h, pictured, flat, look: dress(title).look });
			const boxes = lines.map(({ x, y, size, long, across }) => {
				const [wide, tall] = across ? [long, size] : [size, long];
				return [x - wide / 2, y - tall / 2, x + wide / 2, y + tall / 2];
			});
			for (const { size } of lines) expect(size, at).toBeGreaterThan(2.4);
			boxes.forEach(([l, t, r, b], i) => {
				expect(Math.min(l, t), at).toBeGreaterThan(-0.5);
				expect(r, at).toBeLessThan(w + 0.5);
				expect(b, at).toBeLessThan(h + 0.5);
				for (const [l2, t2, r2, b2] of boxes.slice(i + 1)) expect(Math.min(r, r2) - Math.max(l, l2) > 0.5 && Math.min(b, b2) - Math.max(t, t2) > 0.5, at).toBe(false);
			});
		}
	});
	it('says the title in full on a phone, and can be read', () => {
		const long = ['A Treatise Concerning the Principles of Human Knowledge', 'The Origin of Consciousness in the Breakdown of the Bicameral Mind', 'An Enquiry Concerning Human Understanding and the Principles of Morals'];
		for (const title of [...titles, ...long]) for (const author of names) for (const [w, h] of [[10, 66], [12, 118], [19, 140], [40, 240]]) for (const pictured of [true, false]) {
			const { lines } = drawBack({ title, author, skin: skinOf(title), pictured, w, h });
			expect(lines.filter(({ of }) => of === 'title').map(({ text }) => text).join(' ').toLowerCase(), `${w} by ${h}`).toBe(title.toLowerCase());
		}
		for (const title of titles.slice(0, 6)) for (const author of names) {
			const { lines } = drawBack({ title, author, skin: skinOf(title), w: 17, h: 140 });
			expect(lines.filter(({ of }) => of === 'title').map(({ text }) => text).join(' ').toLowerCase()).toBe(title.toLowerCase());
		}
		for (const title of titles) {
			const { paper, lines } = drawBack({ title: `${title}`, skin: { ...skinOf(title), band: skinOf(title).paper }, w: 30, h: 240 });
			if (['ribs', 'foil', 'series', 'plain', 'frame'].includes(dress(title).bare)) for (const { fill } of lines) expect(contrast(paper, fill), title).toBeGreaterThan(3);
		}
	});
	it('is as thick as the book has pages', () => {
		expect(girth(800)).toBeGreaterThan(girth(400) * 1.6);
		expect(girth(400)).toBeGreaterThan(girth(200) * 1.6);
		// A paperback of two hundred pages is some 14 mm thick and 20 cm tall.
		expect(girth(208)).toBeCloseTo(0.068, 2);
		expect(girth(null)).toBe(girth(250));
		expect(girth(90_000)).toBe(girth(1200));
	});
	it('has its pages counted by the catalogue, all of a shelf in one go', async () => {
		const asked: string[] = [];
		const catalogue = (async (url: string) => {
			asked.push(new URL(url).searchParams.get('q')!);
			return Response.json({ docs: [{ key: '/works/OL1W', number_of_pages_median: 412 }, { key: '/works/OL2W' }] });
		}) as unknown as typeof fetch;
		expect(await openLibraryPages(catalogue, ['OL1W', 'OL2W', 'custom:x', 'OL3M'])).toEqual({ OL1W: 412 });
		expect(asked).toEqual(['key:/works/OL1W OR key:/works/OL2W']);
		expect(await openLibraryPages(catalogue, [])).toEqual({});
		expect(asked).toHaveLength(1);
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
				if (!place.faced) expect(place.w / high, at).toBeLessThanOrEqual(girth(place.book.pageCount) * 1.1 + 0.01);
				if (i) expect(place.x, at).toBeGreaterThanOrEqual(row[i - 1].x + row[i - 1].w - 0.01);
			});
		}
	});
	it('is full before another begins', () => {
		for (const n of [8, 25, 26, 60, 400]) for (const w of [280, 330, 900]) for (const options of [{}, { high: 140 }, { high: 168 }]) {
			const { rows, high } = shelve(books(n), w, 420, options);
			rows.slice(0, -1).forEach((row, i) => {
				const last = row.at(-1)!;
				const next = rows[i + 1][0];
				const end = last.lean ? last.x - Math.sin((-last.lean * Math.PI) / 180) * last.h + last.w : last.x + last.w;
				expect(end + next.w, `${n} on ${w} by ${high}`).toBeGreaterThan(w - 0.01);
			});
		}
	});
});
