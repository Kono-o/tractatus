import { describe, expect, it } from 'vitest';
import { bookSort, latinName, likeness, normalizeAuthorId, openLibraryBook, openLibraryPages, openLibraryAuthor, openLibrarySearch, toSolrQuery } from '../src/lib/api/books';

/** A catalogue that answers by looking at the question. */
function catalogue(answer: (q: string, params: URLSearchParams) => object[] | null) {
	const asked: string[] = [];
	const fetcher = (async (input: string) => {
		const url = new URL(input);
		const q = url.searchParams.get('q') ?? url.pathname;
		asked.push(q);
		const docs = answer(q, url.searchParams);
		return docs ? new Response(JSON.stringify({ numFound: docs.length, docs })) : new Response('{}', { status: 503 });
	}) as unknown as typeof fetch;
	return { fetcher, asked };
}
const doc = (n: number, title: string, author: string, more: object = {}) => ({ key: `/works/OL${n}W`, title, author_name: [author], author_key: [`OL${n}A`], edition_count: 2, ...more });

describe('what is asked', () => {
	it('leaves the last word open, unless it stands alone', () => {
		expect(toSolrQuery('harry pot')).toBe('(harry pot) OR (harry pot*)');
		expect(toSolrQuery('dune')).toBe('dune');
		expect(toSolrQuery('war and')).toBe('(war and) OR (war and*)');
		expect(toSolrQuery('catch 22')).toBe('catch 22');
	});
	it('recognises ids and ISBNs, and defuses operators', () => {
		expect(toSolrQuery('https://openlibrary.org/works/OL27482W/The_Hobbit')).toBe('key:/works/OL27482W');
		expect(toSolrQuery('978-0-547-92822-7')).toBe('isbn:9780547928227');
		expect(toSolrQuery('title:"x" OR *')).toBe('title x or');
	});
	it('knows its sorts and author ids', () => {
		expect([bookSort('new'), bookSort('toString'), bookSort(null)]).toEqual(['new', '', '']);
		expect([normalizeAuthorId('/authors/OL26320A'), normalizeAuthorId('OL26320W')]).toEqual(['OL26320A', null]);
	});
});

describe('spelling', () => {
	it('counts a swapped pair as one slip', () => {
		expect(likeness('gmaes', 'games')).toBeCloseTo(0.8);
		expect(likeness('same', 'same')).toBe(1);
		expect(likeness('', 'x')).toBe(0);
	});
	it('offers the nearest when nothing matches', async () => {
		const { fetcher } = catalogue((q) => (q.includes(' OR gmaes') ? [doc(1, 'Hunger', 'Knut Hamsun'), doc(2, 'The Hunger Games', 'Suzanne Collins', { readinglog_count: 9000 })] : []));
		expect(await openLibrarySearch(fetcher, 'hunger gmaes')).toMatchObject({ near: true, hasMore: false, items: [{ title: 'The Hunger Games' }] });
	});
	it('puts completions above the few literal matches', async () => {
		const { fetcher } = catalogue((q) => (q === 'tolki' ? [doc(1, 'Tolkis bollklubb', 'Johnny')] : [doc(2, 'The Hobbit', 'J.R.R. Tolkien'), doc(3, 'Tolstoy', 'Someone')]));
		const found = await openLibrarySearch(fetcher, 'tolki');
		expect(found.items.map((b) => b.title)).toEqual(['The Hobbit', 'Tolkis bollklubb']);
		expect(found.near).toBe(false);
	});
	it('says nothing rather than something silly', async () => {
		const { fetcher } = catalogue((q) => (q === 'xyzzy' ? [] : [doc(1, 'Something Else', 'A. Writer')]));
		expect((await openLibrarySearch(fetcher, 'xyzzy')).items).toEqual([]);
	});
	it('survives the second question failing', async () => {
		const { fetcher } = catalogue((q) => (q === 'xyzzy' ? [] : null));
		expect((await openLibrarySearch(fetcher, 'xyzzy')).items).toEqual([]);
	});
});

describe('language', () => {
	const work = doc(166894, 'Преступление и наказание', 'Фёдор Достоевский', {
		edition_count: 900, cover_i: 1, author_alternative_name: ['Fyador Dostoevsky', 'Fyodor Dostoyevsky', 'Fyodor M. Dostoyevsky', 'Dostoyevsky', 'Ф. Достоевский']
	});
	const english = { key: '/works/OL166894W', editions: { docs: [{ title: 'Crime and Punishment.', language: ['eng'], cover_i: 7 }] } };
	it('shows a translated classic under its English title, cover and author', async () => {
		const { fetcher } = catalogue((q) => (q.startsWith('key:') ? [english] : [work]));
		const [book] = (await openLibrarySearch(fetcher, 'crime punishment dostoyevsky')).items;
		expect(book).toMatchObject({ title: 'Crime and Punishment', originalTitle: 'Преступление и наказание', author: 'Fyodor Dostoyevsky', coverI: 7, authorId: 'OL166894A' });
	});
	it('keeps the original when the editions cannot be had', async () => {
		const { fetcher } = catalogue((q) => (q.startsWith('key:') ? null : [work]));
		expect((await openLibrarySearch(fetcher, 'crime')).items[0].title).toBe('Преступление и наказание');
	});
	it('knows the works whose English edition is misfiled', async () => {
		const kant = { ...doc(99844, 'Kritik der reinen Vernunft', 'Immanuel Kant', { edition_count: 153 }), cover_i: 1 };
		const { fetcher } = catalogue((q) => (q.startsWith('key:') ? [{ key: '/works/OL99844W', editions: { docs: [{ title: "Kant's Critique of judgement", language: ['eng'], cover_i: 7 }] } }] : [kant]));
		expect((await openLibrarySearch(fetcher, 'critique pure reason')).items[0]).toMatchObject({ title: 'Critique of Pure Reason', originalTitle: 'Kritik der reinen Vernunft', coverI: 8462052 });
		expect((await openLibrarySearch(fetcher, 'kritik der reinen vernunft')).items[0].title).toBe('Kritik der reinen Vernunft');
	});
	it('does not rename a book the reader named', async () => {
		const { fetcher, asked } = catalogue(() => [doc(1, 'Cien años de soledad', 'Gabriel García Márquez', { edition_count: 500 })]);
		expect((await openLibrarySearch(fetcher, 'cien anos de soledad')).items[0].title).toBe('Cien años de soledad');
		expect(asked.some((q) => q.startsWith('key:'))).toBe(false);
	});
	it('leaves a Latin name as it is', () => expect(latinName('Gabriel García Márquez', ['X Y'])).toBe('Gabriel García Márquez'));
});

it('an author has a name, dates and books', async () => {
	const fetcher = (async (input: string) =>
		new Response(JSON.stringify(input.includes('/authors/')
			? { name: 'Jane Austen', bio: { value: 'Wrote <i>novels</i>.' }, birth_date: '1775', photos: [-1, 5] }
			: { numFound: 30, docs: [doc(1, 'Emma', 'Jane Austen')] }))) as unknown as typeof fetch;
	expect(await openLibraryAuthor(fetcher, 'OL21594A')).toMatchObject({
		name: 'Jane Austen', bio: 'Wrote novels.', born: '1775', died: null, photo: 'https://covers.openlibrary.org/a/id/5-M.jpg', books: { total: 30, hasMore: true, items: [{ title: 'Emma' }] }
	});
});

describe('catalogue recovery', () => {
	it('keeps valid works, trims titles and removes duplicate and wrong-kind results', async () => {
		const fetcher = async () => Response.json({ numFound: 56, docs: [
			null, { key: 99, title: 'broken' }, { key: 'OL2A', title: 'writer' },
			{ key: 'OL3W', title: {} }, { key: 'OL4W', title: '  ' },
			{ key: '/works/OL1W', title: ' Emma ', author_name: [null, ' Jane Austen '], author_alternative_name: {}, cover_i: -1 },
			{ key: 'OL1W', title: 'duplicate' }
		] });
		const page = await openLibrarySearch(fetcher, 'emma');
		expect(page.items).toMatchObject([{ olid: 'OL1W', title: 'Emma', author: 'Jane Austen', coverI: null }]);
	});
	it.each(['null', '[]', '{"docs":"none"}', '{"docs":', '{}'])('reports unavailable for an incomplete catalogue answer %s', async raw => {
		await expect(openLibrarySearch(async () => new Response(raw), 'emma')).rejects.toMatchObject({ kind: 'unavailable' });
	});
	it('keeps pagination when suggestions are added to a full page', async () => {
		const fetcher = async (url: RequestInfo | URL) => {
			const direct = new URL(String(url)).searchParams.get('q') === 'tolki';
			return Response.json({ numFound: 25, docs: direct
				? Array.from({ length: 24 }, (_, i) => doc(i + 1, 'Tolki ' + i, 'A'))
				: [doc(100, 'The Hobbit', 'Tolkien')] });
		};
		const result = await openLibrarySearch(fetcher, 'tolki');
		expect(result.items[0].title).toBe('The Hobbit');
		expect(result.hasMore).toBe(true);
	});
	it('finds the correct work among broken edition pointers and uses secondary metadata', async () => {
		const fetcher = async (url: RequestInfo | URL) => Response.json(String(url).includes('/books/')
			? { works: [null, { key: 'OL2M' }, { key: 'OL1W' }] }
			: String(url).includes('/works/') ? { title: 'Emma', covers: [-1, 73], subjects: [null, 'Classics', 'Classics'] }
			: { docs: [doc(1, 'Emma', 'Jane Austen', { number_of_pages_median: -4, subject: [] })] });
		expect(await openLibraryBook(fetcher, 'OL5M')).toMatchObject({ olid: 'OL1W', title: 'Emma', pages: null, coverI: 73, subjects: ['Classics'] });
	});
	it('only counts valid page totals for requested works', async () => {
		const response = { docs: [12, -1, 0, 2.5, 32].map((n, i) => ({ key: 'OL' + i + 'W', number_of_pages_median: n })) };
		const counts = await openLibraryPages(async () => Response.json(response), ['OL0W', 'OL1W', 'OL2W', 'OL3W']);
		expect(counts).toEqual({ OL0W: 12 });
	});
	it('rejects a 13 digit ISBN with a letter at the end', () => {
		expect(toSolrQuery('978012345678X')).not.toContain('isbn:');
	});
	it('retains transpositions and symmetry even for very unequal title lengths', () => {
		for (const [left, right, distance] of [['ab', 'ba', 1], ['abc', 'cab', 2], ['abb', 'abab', 1], ['sitting', 'kitten', 3], ['a'.repeat(50000), 'aa', 49998]] as const) {
			expect(likeness(left, right)).toBeCloseTo(1 - distance / Math.max(left.length, right.length));
			expect(likeness(right, left)).toBe(likeness(left, right));
		}
	});
});
