import { expect, it, vi } from 'vitest';
import type { BookSummary } from '../src/lib/api/books';
import { fileName, fromFile } from '../src/lib/editor/files';
import { archive } from '../src/lib/export';
import { findBook, parseCsv, readLibrary, sameBook } from '../src/lib/import';
import { strFromU8, unzipSync } from 'fflate';

const book = (id: string, title: string, author: string | null) : BookSummary => ({ olid: id, title, author, coverI: null, year: null, editions: null });

it('reads quoted cells that hold commas, quotes and new lines', () => {
	expect(parseCsv('\uFEFFa,b\r\n"x, ""y""\nz",2\r\n\r\n,\n3,')).toEqual([['a', 'b'], ['x, "y"\nz', '2'], ['3', '']]);
});

it('reads a Goodreads export', () => {
	const head = 'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies';
	const line = (o: Record<string, string>) => head.split(',').map((h) => `"${(o[h] ?? '').replaceAll('"', '""')}"`).join(',');
	const { source, rows, unfinished } = readLibrary(
		[
			head,
			line({ Title: 'The Two Towers (The Lord of the Rings, #2)', Author: 'J.R.R.  Tolkien', ISBN: '="0261102362"', ISBN13: '="9780261102361"', 'My Rating': '4', 'Date Read': '2023/1/5', 'Date Added': '2022/12/30', 'Exclusive Shelf': 'read', 'My Review': 'Grand.<br/><br/>Really &amp; truly.', 'Read Count': '2' }),
			line({ Title: 'Middlemarch', Author: 'George Eliot', ISBN: '=""', ISBN13: '=""', 'My Rating': '0', 'Date Added': '2024/02/30', 'Exclusive Shelf': 'to-read' }),
			line({ Title: 'Ulysses', Author: 'James Joyce', 'Exclusive Shelf': 'abandoned' })
		].join('\n')
	);
	expect(source).toBe('Goodreads');
	expect(unfinished).toBe(1);
	expect(rows).toMatchObject([
		{ status: 'read', title: 'The Two Towers', bookAuthor: 'J.R.R. Tolkien', isbn: '9780261102361', rating: 4, endDate: '2023-01-05', addedAt: '2022-12-30', review: 'Grand.\n\nReally & truly.', reread: true },
		{ status: 'want', title: 'Middlemarch', isbn: null, rating: null, addedAt: null, reread: false }
	]);
});

it('reads a StoryGraph export', () => {
	const { rows, unfinished } = readLibrary(
		'Title,Authors,Contributors,ISBN/UID,Format,Read Status,Date Added,Last Date Read,Dates Read,Read Count,Star Rating,Review\n' +
			'Emma,"Jane Austen, Somebody Else",,9780141439587,paperback,read,2023/05/01,2023/05/20,"2021/01/01-2021/01/09, 2023/05/02-2023/05/20",2,4.25,\n' +
			'Dune,Frank Herbert,,,digital,currently-reading,2023/05/01,,,0,,\n' +
			'It,Stephen King,,,digital,did-not-finish,2023/05/01,,,0,,'
	);
	expect(unfinished).toBe(1);
	expect(rows).toMatchObject([{ status: 'read', bookAuthor: 'Jane Austen', startDate: '2023-05-02', endDate: '2023-05-20', rating: 4.5, reread: true }, { status: 'reading', title: 'Dune', rating: null }]);
});

it('reads back what this app exports', () => {
	const log = { id: '1', bookId: 'OL1W', title: '-ism', bookAuthor: 'A', coverUrl: null, rating: 3.5, liked: null, reread: true, review: 'Two\nlines', startDate: '2026-01-01', endDate: '2026-01-02', createdAt: '', updatedAt: '' };
	const files = unzipSync(archive({ exportedAt: '', profile: {} as never, essays: [], diary: [log], shelf: [{ bookId: 'OL2W', title: 'Later', bookAuthor: null, firstPublishYear: 1900, addedAt: '2026-01-03T00:00:00Z' } as never], comments: [], likes: [], following: [], followers: [] }));
	expect(readLibrary(strFromU8(files['diary.csv'])).rows).toMatchObject([{ bookId: 'OL1W', title: '-ism', status: 'read', rating: 3.5, reread: true, review: 'Two\nlines' }]);
	expect(readLibrary(strFromU8(files['shelf.csv'])).rows).toMatchObject([{ bookId: 'OL2W', status: 'want', addedAt: '2026-01-03', year: 1900 }]);
	expect(() => readLibrary('name,age\na,1')).toThrow(/not a file we know/);
});

it('matches by number, then by name, and never settles for a different book', async () => {
	const row = { title: 'Crime and Punishment', bookAuthor: 'Fyodor Dostoevsky' };
	expect(sameBook(row, book('OL1W', 'Crime and Punishment', 'Fyodor Dostoyevsky'))).toBe(true);
	expect(sameBook(row, book('OL2W', 'The Idiot', 'Fyodor Dostoyevsky'))).toBe(false);
	expect(sameBook(row, book('OL3W', 'Crime and Punishment', 'Somebody Different'))).toBe(false);
	const search = vi.fn(async (q: string) => (q === '123456789X' ? [] : [book('OL2W', 'The Idiot', 'Fyodor Dostoyevsky'), book('OL1W', 'Crime and Punishment', 'Fyodor Dostoyevsky')]));
	expect(await findBook({ ...row, isbn: '123456789X' } as never, search)).toMatchObject({ olid: 'OL1W' });
	expect(search).toHaveBeenCalledTimes(2);
	expect(await findBook({ ...row, isbn: null } as never, async () => [])).toBeNull();
});

it('takes a markdown file apart', () => {
	expect(fromFile('---\ntitle: "A \\"b\\""\npublished: true\n---\n\nText\n')).toEqual({ title: 'A "b"', content: 'Text' });
	expect(fromFile('# Title #\r\n\r\nBody\r\n')).toEqual({ title: 'Title', content: 'Body' });
	expect(fromFile('---\n\nA rule first')).toEqual({ title: '', content: '---\n\nA rule first' });
	expect(fromFile('## Not a title\n\nx').content).toBe('## Not a title\n\nx');
	expect([fileName('Où est-ce ?'), fileName('  '), fileName('思考')]).toEqual(['ou-est-ce.md', 'untitled.md', '思考.md']);
});
