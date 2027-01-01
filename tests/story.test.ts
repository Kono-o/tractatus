import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { Year, YearBook } from '../src/lib/api/schema';
import { sceneOf, shapeOf, yearPicture } from '../src/lib/server/year';
import { factsOf, legible, marksOf, perforated, restOf, stampsOf, thanksFor } from '../src/lib/poster';
import { creditOf } from '../src/lib/server/portraits';
import { shortDate } from '../src/lib/format';
import { calendar, label, likeness, stamp } from '../src/lib/slides';
import { keepsakes, lengthOf, openBook } from '../src/lib/spread';
import { figures, inksOf, paperAsked, shelfOf, spread, standing, weeksOf } from '../src/lib/sum';
import { EMBLEMS, EVERY, figuresOf, guessOf, height, isEmpty, isOver, lasting, recordsOf, sayingOf, scenesOf, season, thinkerOf, usualHour, withPages } from '../src/lib/year';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$app/server', () => ({ read: (url: string) => new Response(new Uint8Array(readFileSync(new URL(`..${url}`, import.meta.url)))) }));

// Nobody is asked for a portrait or a cover from here.
vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));

const zeros = (n: number) => Array<number>(n).fill(0);
const book = (i: number, more: Partial<YearBook> = {}): YearBook => ({ bookId: `OL${i}W`, title: `Book ${i}`, bookAuthor: `Author ${i}`, coverUrl: null, rating: 4, liked: false, pageCount: 300, endDate: '2026-03-08', ...more });

function year(change: (y: Year) => void = () => {}): Year {
	const y: Year = {
		year: 2026, reader: { userId: 'ada', username: 'ada', avatarUrl: null, avatarSeed: 'ada' }, years: [2026], shared: false,
		books: { finished: 0, pages: 0, reviews: 0, liked: 0, rereads: 0, authors: 0, averageRating: null, ratings: zeros(10), months: zeros(12), goal: null, before: null, topAuthors: [], best: [], all: [], first: null, longest: null, shortest: null, quickest: null },
		essays: { published: 0, words: 0, likes: 0, comments: 0, readers: 0, readFor: 0, tags: [], longest: null, loved: null },
		reading: { essays: 0, words: 0, writers: 0, writer: null, tags: [] },
		time: { books: 0, essays: 0, writing: 0, since: null },
		days: { active: 0, streak: null, busiest: null, calendar: {}, hours: zeros(24), weekdays: zeros(7) },
		people: { likesGiven: 0, comments: 0, heard: 0, followers: 0, following: 0, messages: 0, closest: null }
	};
	change(y);
	return y;
}
const full = year((y) => {
	const all = Array.from({ length: 12 }, (_, i) => book(i, { bookAuthor: i < 5 ? 'Plato' : `Author ${i}` }));
	Object.assign(y.books, { finished: 12, pages: 3600, authors: 8, averageRating: 4, months: Array(12).fill(1), topAuthors: [{ author: 'Plato', books: 5, covers: all.slice(0, 3) }], best: all.slice(0, 5), all, goal: 10, before: 6 });
	y.books.ratings[7] = 12;
	Object.assign(y.essays, { published: 2, words: 5500, likes: 3 });
	y.reading = { essays: 4, words: 4000, writers: 2, writer: { ...y.reader, username: 'bertrand', essays: 3 }, tags: ['logic'] };
	y.time = { books: 6000, essays: 80, writing: 120, since: '2026-01-02' };
	Object.assign(y.days, { active: 40, streak: { days: 6, from: '2026-03-01', to: '2026-03-06' }, calendar: { '2026-03-01': 3 } });
	y.days.hours[21] = 20;
	Object.assign(y.people, { heard: 7, followers: 2 });
});

describe('the slides', () => {
	it('leave out what there is nothing to say about', () => {
		expect(isEmpty(year())).toBe(true);
		expect(scenesOf(year())).toEqual(['open', 'sum']);
		expect(scenesOf(full)).toEqual(['open', 'time', 'books', 'pages', 'author', 'best', 'read', 'wrote', 'people', 'hour', 'days', 'thinker', 'sum']);
		// Over all the years there is no calendar to show.
		expect(scenesOf({ ...full, year: null, days: { ...full.days, calendar: null } })).not.toContain('days');
	});
	it('are all there for the reader, and say what is missing', () => {
		expect(EVERY).toHaveLength(14);
		expect(EVERY.at(-1)).toBe('sum');
		for (const id of EVERY) {
			const said = sayingOf(year(), id);
			expect(said.lead, id).toBeTruthy();
			expect(Object.values(said).join(' '), id).not.toMatch(/undefined|NaN|null/);
			expect(sayingOf(year((y) => (y.year = 2020)), id).lead, id).not.toMatch(/ yet$/);
		}
		expect(sayingOf(year((y) => (y.books.finished = 0)), 'books')).toMatchObject({ n: 0, of: 'books' });
	});
	it('count the pages the catalogue knows of where the reader did not say', () => {
		const y = year((y) => {
			const all = [book(1, { pageCount: null }), book(2, { pageCount: null }), book(3, { pageCount: 100 }), book(4, { pageCount: null })];
			Object.assign(y.books, { finished: 4, pages: 100, all, longest: all[2], shortest: all[2], best: all.slice(0, 1) });
			y.time.books = 1190;
		});
		const known: Record<string, number> = { OL1W: 700, OL2W: 50 };
		const told = withPages(y, ({ bookId }) => known[bookId] ?? null);
		expect(told.books).toMatchObject({ pages: 850, longest: { bookId: 'OL1W' }, shortest: { bookId: 'OL2W' }, best: [{ pageCount: 700 }] });
		// 700, 50 and 100 pages, and 250 for the one nobody knows.
		expect(told.time.books).toBe(1540);
		told.shared = true;
		expect(y.shared).toBe(true);
		expect(withPages(y, () => null)).toBe(y);
	});
	it('speak to the reader, and about them to anybody else', () => {
		for (const id of scenesOf(full)) {
			const said = Object.values(sayingOf(full, id, false)).join(' ').replace('Your philosopher', '');
			expect(said, id).not.toMatch(/\byour?\b/i);
			expect(Object.values(sayingOf(full, id)).join(' '), id).not.toMatch(/@ada|undefined|NaN/);
		}
	});
	it('say one and many as they should be', () => {
		expect(sayingOf(year((y) => (y.books.finished = 1)), 'books')).toMatchObject({ n: 1, of: 'book' });
		expect(sayingOf(full, 'books')).toMatchObject({ n: 12, of: 'books', line: 'Your goal was 10.' });
		expect(figuresOf(full)).toEqual([['12', 'books'], ['3,600', 'pages'], ['103', 'hours'], ['2', 'essays written'], ['4', 'essays read'], ['40', 'days here']]);
		expect(figuresOf(year())).toEqual([]);
	});
});

describe('what it comes to', () => {
	it('measures time and paper in what fits', () => {
		expect(lasting(1)).toEqual({ n: 1, unit: 'minute' });
		expect(lasting(6200)).toEqual({ n: 103, unit: 'hours' });
		expect(height(3600).cm).toBe('24 cm');
	});
	it('needs a few things before it names an hour', () => {
		expect(usualHour(year())).toBeNull();
		expect(usualHour(full)).toBe(21);
	});
	it('finds a philosopher for whoever did enough', () => {
		expect(thinkerOf(year())).toBeNull();
		expect(thinkerOf(full)?.id).toBe('plato');
		expect(thinkerOf(year((y) => { y.books.finished = 5; y.books.averageRating = 1.5; y.books.ratings[2] = 5; }))?.id).toBe('schopenhauer');
		expect(thinkerOf(year((y) => (y.essays.published = 9)))?.id).toBe('montaigne');
	});
	it('knows a good many of them, each with a drawing and a face', () => {
		const ids = Object.keys(EMBLEMS);
		expect(ids.length).toBeGreaterThan(30);
		expect(readdirSync(new URL('../src/lib/thinkers', import.meta.url)).map((file) => file.replace('.jpg', '')).sort()).toEqual([...ids].sort());
		const like = (change: (y: Year) => void) => thinkerOf(year((y) => { y.books.finished = 3; change(y); }))?.id;
		expect(like((y) => (y.books.finished = 60))).toBe('borges');
		expect(like((y) => (y.days.hours[1] = 20))).toBe('dostoevsky');
		expect(like((y) => (y.reading.essays = 40))).toBe('woolf');
		expect(like((y) => (y.books.longest = { ...book(1), pageCount: 1225 }))).toBe('tolstoy');
		expect(like((y) => { y.books.finished = 8; y.books.months[6] = 7; y.books.reviews = 1; })).toBe('camus');
		expect(like(() => {})).toBe('weil');
		expect(thanksFor({ id: 'tagore' } as never, [])).toContain('Georges Chevalier');
	});
	it('is brought up for the first week after it', () => {
		expect([[2026, 11, 31, 23], [2027, 0, 1, 0], [2027, 0, 7, 23], [2027, 0, 8, 0], [2027, 6, 1, 0]].map(([y, m, d, h]) => season(new Date(y, m, d, h)))).toEqual([null, 2026, 2026, null, null]);
		expect([isOver(2026, new Date(2026, 11, 31)), isOver(2026, new Date(2027, 0, 1))]).toEqual([false, true]);
	});
});

describe('the last slide', () => {
	it('has its figures in full rows of three', () => {
		// One that has only begun is filled up to two rows with what is still at nothing.
		expect(figures(year()).map(({ value }) => value)).toEqual(Array(6).fill('0'));
		expect(figures(full)).toHaveLength(9);
		expect(figures(full).slice(0, 6).map(({ value, unit, label }) => [value, unit, label].filter(Boolean).join(' '))).toEqual(['12 books', '3,600 pages', '103 hours', '40 days here', '6 days in a row', '9 pm busiest hour']);
		expect(figures(year((y) => { y.books.finished = 1; y.books.pages = 90; y.days.active = 1; y.books.authors = 1; })).map(({ label }) => label)).toEqual(['book', 'pages', 'day here', 'author', 'minutes', 'days in a row']);
	});
	it('shows no book twice', () => {
		expect(standing(full).map(({ bookId }) => bookId)).toEqual(['OL0W', 'OL1W', 'OL2W', 'OL3W', 'OL4W']);
		expect(standing(year((y) => { y.books.best = [book(1)]; y.books.all = [book(2), book(1)]; }))).toHaveLength(2);
		const only = year((y) => { y.books.all = [book(1)]; y.books.first = y.books.longest = book(1); });
		expect(recordsOf(only)).toHaveLength(1);
	});
	it('has a place for every week from the first of January to the last of December', () => {
		const { weeks, months } = weeksOf(full)!;
		expect(weeks).toHaveLength(53);
		// It began on a Thursday, and the first of March was a Sunday.
		expect(weeks.flatMap((tall, week) => (tall ? [[week, tall]] : []))).toEqual([[8, 1]]);
		expect(months).toHaveLength(12);
		expect(months[2]).toEqual({ week: 8, name: 'Mar' });
		expect(weeksOf(year())!.weeks).toEqual(Array(53).fill(0));
		expect(weeksOf(year((y) => (y.days.calendar = null)))).toBeNull();
	});
	it('hangs five bookmarks, and says the rest beside them', () => {
		expect(marksOf(year()).map(({ id }) => id)).toHaveLength(5);
		expect(new Set(marksOf(full).map(({ id }) => id)).size).toBe(5);
		const said = new Set(marksOf(full).map(({ id }) => id));
		expect(restOf(full).length).toBeGreaterThan(2);
		expect(restOf(full).some(({ id }) => said.has(id))).toBe(false);
		expect(restOf(year())).toEqual([]);
		expect(factsOf(year())).toEqual([]);
		expect(factsOf(year((y) => { y.books.longest = { ...book(1), pageCount: 1200 }; y.books.finished = 4; y.books.months[2] = 3; })).map(({ label, note, value }) => [label, note, value])).toEqual([['Longest book', '1,200 pages', 'Book 1'], ['Busiest month', '3 books', 'March']]);
		expect([legible('#ffffff'), legible('#2010a0')].map((ink) => ink === '#ffffff')).toEqual([false, true]);
	});
	it('has a line in its book for every week, and marks those with something in them', () => {
		const inks = inksOf('own', 'ada', null);
		const both = openBook(full, inks)!;
		expect(both.art.match(/class="week"/g)).toHaveLength(53);
		expect(both.art.match(/class="line"/g)).toHaveLength(1);
		const words = both.words.map(({ text }) => text);
		expect(words).toEqual(expect.arrayContaining(['Jan', 'Dec', ...restOf(full).map(({ label }) => label)]));
		// Every month has room for one of its books, and the pages are never left.
		expect(both.plates.every(({ x, y, w, h }) => x > 30 && x + w < 470 && y + h < 345)).toBe(true);
		// With nothing else to say the weeks have both pages, and without a calendar the figures do.
		expect(openBook(full, inks, false)!.words.filter(({ x }) => x > 484)).toHaveLength(6);
		expect(openBook(year((y) => (y.days.calendar = null)), inks)).toBeNull();
	});
	it('lays down what there is to say about the year, so that it fits', () => {
		const inks = inksOf('own', 'ada', null);
		expect(keepsakes(year(), null, inks)).toEqual([]);
		const things = keepsakes(year((y) => { y.books.longest = { ...book(1), title: 'The Hitchhiker’s Guide to the Galaxy', pageCount: 1200 }; y.books.months[8] = 11; }), thinkerOf(full), inks);
		expect(things.map(({ id }) => id)).toEqual(['card', 'longest', 'month'].slice(thinkerOf(full) ? 0 : 1));
		for (const { w, words } of things) for (const { text, size, face } of words) expect(lengthOf(text, size, face)).toBeLessThan(w - 24);
	});
	it('has room on its labels, stamps and cards for the longest of names', () => {
		const inks = inksOf('own', 'ada', null);
		const long = 'Georg Wilhelm Friedrich Hegel the Elder';
		for (const { w, words } of [label(long, inks[0], 'hour'), stamp(long, '12 books', inks[0]), likeness({ ...thinkerOf(full)!, name: long }, inks)])
			for (const { x, text, size, face, from } of words) expect((from === 'middle' ? x - lengthOf(text, size, face) / 2 : 0) + lengthOf(text, size, face)).toBeLessThan(w - 15);
	});
	it('inks in every day of its calendar that there was something on', () => {
		const inks = inksOf('own', 'ada', null);
		for (const across of [2, 3, 4, 6]) {
			const { art, words, w } = calendar(year((y) => { y.days.calendar = { '2026-01-01': 1, '2026-02-28': 4, '2026-12-31': 2 }; y.days.busiest = { day: '2026-02-28', things: 4 }; }), inks, across);
			expect(art.match(/class="day"/g)).toHaveLength(3);
			expect(words.map(({ text }) => text)).toEqual(expect.arrayContaining(['2026', 'Jan', 'Dec', `Busiest on ${shortDate('2026-02-28')}`]));
			expect(words.every(({ x }) => x < w)).toBe(true);
		}
		expect(calendar(year((y) => (y.days.calendar = null)), inks, 3).art).not.toContain('class="day"');
	});
	it('puts writers on its stamps, and then the best books', () => {
		expect(stampsOf(year())).toEqual([]);
		const some = stampsOf(year((y) => { y.books.topAuthors = [{ author: 'Ludwig Wittgenstein', books: 3, covers: [book(1)] }]; y.books.best = [book(1), { ...book(2), rating: 5 }]; }));
		expect(some.map(({ author, name, note }) => [author, name, note])).toEqual([['Ludwig Wittgenstein', 'Wittgenstein', '3 books'], [null, expect.any(String), '5 stars']]);
		expect(perforated(214, 268).startsWith('M0 0l')).toBe(true);
	});
	it('takes only portraits that are free, and names whoever has to be named', () => {
		expect([creditOf('Public domain', 'Somebody'), creditOf('CC0', undefined)]).toEqual([null, null]);
		expect(creditOf('CC BY-SA 4.0', '<a href="x">Martin  Kraft</a>')).toBe('Martin Kraft, CC BY-SA 4.0');
		expect([creditOf('CC BY-SA 4.0', ''), creditOf('Fair use', 'Somebody'), creditOf(undefined, 'Somebody')]).toEqual([false, false, false]);
	});
	it('takes only colours there are', () => {
		expect([paperAsked('moss'), paperAsked('toString'), paperAsked(null)]).toEqual(['moss', 'own', 'own']);
		expect(paperAsked('ff0000'.repeat(5))).toBe('ff0000'.repeat(5));
		expect(paperAsked('ff0000'.repeat(4))).toBe('own');
		expect(inksOf('own', 'ada', null)).toEqual(inksOf('own', 'ada', undefined));
		expect(inksOf('moss', 'ada', null)).toEqual(inksOf('moss', 'bertrand', null));
		expect(inksOf('own', 'ada', null)).not.toEqual(inksOf('own', 'bertrand', null));
		expect(spread(inksOf('own', 'ada', null), 12)).toHaveLength(12);
	});
	it('has the best in the middle of its shelf, facing you', () => {
		expect(shelfOf(full).map(({ faced }) => (faced ? 'F' : '|')).join('')).toBe('||||FFF||||');
		expect(shelfOf(year((y) => { y.books.all = [book(1)]; }))).toMatchObject([{ faced: true }]);
	});
	it('asks whom they read most only when there is something to choose from', () => {
		expect(guessOf(full)).toBeNull();
		const asked = guessOf(year((y) => (y.books.topAuthors = [['Plato', 3], ['Kant', 1], ['Hume', 1]].map(([author, books]) => ({ author: author as string, books: books as number, covers: [book(1)] })))))!;
		expect(asked.right).toBe('Plato');
		expect([...asked.among].sort()).toEqual(['Hume', 'Kant', 'Plato']);
	});
});

describe('the pictures', () => {
	/** Width and height as a JPEG has them. */
	function sizeOf(bytes: Uint8Array): [number, number] {
		const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
		for (let at = 2; ; at += 2 + view.getUint16(at + 2)) if (view.getUint8(at + 1) >= 0xc0 && view.getUint8(at + 1) <= 0xc2) return [view.getUint16(at + 7), view.getUint16(at + 5)];
	}
	const at = (query: string) => new URL(`https://tractatus.test/?${query}`);

	it('are only of slides there are', () => {
		expect(sceneOf(full, 'books')).toBe('books');
		expect(sceneOf(year(), 'books')).toBeNull();
		expect(sceneOf(full, 'nonsense')).toBeNull();
	});
	it('come out tall and square, whichever slide it is', async () => {
		for (const id of ['books', 'thinker', 'sum'] as const) expect(sizeOf((await yearPicture(full, id, shapeOf(at('shape=story')))).picture)).toEqual([1080, 1920]);
		expect(sizeOf((await yearPicture(full, 'days', shapeOf(at('shape=square')))).picture)).toEqual([1080, 1080]);
		for (const id of ['hour', 'sum'] as const) expect(sizeOf((await yearPicture(full, id, shapeOf(at('shape=square')), 'sea')).picture)).toEqual([1080, 1080]);
	}, 30_000);
});
