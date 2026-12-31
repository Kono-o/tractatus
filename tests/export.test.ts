import { strFromU8, unzipSync } from 'fflate';
import { expect, it } from 'vitest';
import { readLibrary } from '../src/lib/import';
import { fromFile } from '../src/lib/editor/files';
import { archive, csv, essayFile } from '../src/lib/export';

it('quotes what needs quoting and defuses formulas', () => {
	const rows = [{ a: 'plain', b: 'say "hi", twice\nthen stop' }, { a: '=HYPERLINK("x")', b: null }, { a: -1, b: 0 }];
	expect(csv(rows, [['A', (r) => r.a], ['B', (r) => r.b]])).toBe('\uFEFFA,B\r\nplain,"say ""hi"", twice\nthen stop"\r\n"\'=HYPERLINK(""x"")",\r\n-1,0\r\n');
});

it('keeps every essay, even two with the same address', () => {
	const essay = (content: string) => ({ title: 'A "title"', slug: '', content, isPublic: false, publishedAt: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' });
	const files = unzipSync(archive({ exportedAt: '', profile: {} as never, essays: [essay('one'), essay('two é')], diary: [], shelf: [], comments: [], likes: [], following: [], followers: [] }));
	expect(strFromU8(files['drafts/a-title.md'])).toContain('title: "A \\"title\\""');
	expect(strFromU8(files['drafts/a-title-2.md'])).toContain('two é');
});

it('uses portable names and cannot escape the archive folder through a malformed slug', () => {
	const essays = ['../outside', 'con', 'abc', 'ABC'].map((slug, i) => ({ title: i === 0 ? 'Safe' : 'ABC', slug, content: 'words', isPublic: true, createdAt: '', updatedAt: '', publishedAt: null }));
	const files = unzipSync(archive({ essays, shelf: [], diary: [] } as never));
	expect(Object.keys(files).filter(name => name.startsWith('essays/'))).toEqual(['essays/safe.md', 'essays/_con.md', 'essays/abc.md', 'essays/abc-2.md']);
});
it('escapes formula-like headers and protects literal apostrophes on reimport', () => {
	const lines = csv([{ title: "'=literal" }], [['Title', row => row.title], ['Open Library ID', () => 'OL1W'], [' +header', () => ' =1']]);
	expect(lines).toContain("' +header");
	expect(lines).toContain("' =1");
	expect(readLibrary(lines).rows[0].title).toBe("'=literal");
});
it('round trips a matching first heading and quotes tag and cover metadata', () => {
	const source = essayFile({ title: 'Title', content: '# Title\n\nBody', tags: ['yes', 'one, two'], cover: { url: 'https://example.org/a#b', x: 0, y: 0 }, isPublic: false, publishedAt: null, createdAt: '2025-01-01', updatedAt: '2025-05-01' });
	expect(source).toContain('tags: ["yes","one, two"]');
	expect(fromFile(source).content).toBe('# Title\n\nBody');
});
