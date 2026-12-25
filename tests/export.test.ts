import { strFromU8, unzipSync } from 'fflate';
import { expect, it } from 'vitest';
import { archive, csv } from '../src/lib/export';

it('quotes what needs quoting and defuses formulas', () => {
	const rows = [{ a: 'plain', b: 'say "hi", twice\nthen stop' }, { a: '=HYPERLINK("x")', b: null }, { a: -1, b: 0 }];
	expect(csv(rows, [['A', (r) => r.a], ['B', (r) => r.b]])).toBe('\uFEFFA,B\r\nplain,"say ""hi"", twice\nthen stop"\r\n"\'=HYPERLINK(""x"")",\r\n-1,0\r\n');
});

it('keeps every essay, even two with the same address', () => {
	const essay = (content: string) => ({ title: 'A "title"', slug: '', content, isPublic: false, publishedAt: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' });
	const files = unzipSync(archive({ exportedAt: '', profile: {} as never, essays: [essay('one'), essay('two é')], diary: [], shelf: [], comments: [], likes: [], following: [], followers: [] }));
	expect(strFromU8(files['drafts/untitled.md'])).toContain('title: "A \\"title\\""');
	expect(strFromU8(files['drafts/untitled-2.md'])).toContain('two é');
});
