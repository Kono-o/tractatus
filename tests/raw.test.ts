import { expect, it } from 'vitest';
import { enter, indent, link, prefix, wrap, type RawEdit } from '../src/lib/editor/raw';

/** "|" marks the ends of the selection, before and after. */
function run(marked: string, edit: (text: string, from: number, to: number) => RawEdit | null): string | null {
	const from = marked.indexOf('|');
	const to = marked.lastIndexOf('|') === from ? from : marked.lastIndexOf('|') - 1;
	const text = marked.replaceAll('|', '');
	const e = edit(text, from, to);
	if (!e) return null;
	const done = text.slice(0, e.from) + e.text + text.slice(e.to);
	const [a, b] = e.select;
	return a === b ? `${done.slice(0, a)}|${done.slice(a)}` : `${done.slice(0, a)}|${done.slice(a, b)}|${done.slice(b)}`;
}

it('puts marks on and takes them off', () => {
	const bold = (t: string, a: number, b: number) => wrap(t, a, b, '**');
	expect(run('a |word| b', bold)).toBe('a **|word|** b');
	expect(run('a **|word|** b', bold)).toBe('a |word| b');
	expect(run('a |**word**| b', bold)).toBe('a |word| b');
	expect(run('a | b', bold)).toBe('a **|** b');
});
it('makes links', () => {
	expect(run('a |word| b', (t, a, b) => link(t, a, b))).toBe('a [word](|) b');
	expect(run('a |word| b', (t, a, b) => link(t, a, b, 'https://e.com'))).toBe('a [word](https://e.com)| b');
	expect(run('|', (t, a, b) => link(t, a, b))).toBe('[|]()');
});
it('goes on with lists and quotes, and stops', () => {
	const e = (t: string, a: number) => enter(t, a);
	expect(run('- one|', e)).toBe('- one\n- |');
	expect(run('  9. nine|', e)).toBe('  9. nine\n  10. |');
	expect(run('- [x] done|', e)).toBe('- [x] done\n- [ ] |');
	expect(run('> said|', e)).toBe('> said\n> |');
	expect(run('- one\n- |', e)).toBe('- one\n|');
	expect(run('plain|', e)).toBeNull();
});
it('moves items in and out, and leaves Tab alone elsewhere', () => {
	expect(run('- a\n- b|', (t, a, b) => indent(t, a, b, false))).toBe('- a\n  - b|');
	expect(run('  - b|', (t, a, b) => indent(t, a, b, true))).toBe('- b|');
	expect(run('text|', (t, a, b) => indent(t, a, b, false))).toBeNull();
});
it('starts lines with something', () => {
	const h = (t: string, a: number, b: number) => prefix(t, a, b, '## ');
	expect(run('### Old| title', h)).toBe('## Old| title');
	expect(run('## Title|', h)).toBe('Title|');
	expect(run('|a\nb|', (t, a, b) => prefix(t, a, b, '> '))).toBe('|> a\n> b|');
});
