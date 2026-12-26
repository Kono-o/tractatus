import { expect, it } from 'vitest';
import { dashed, isAddress, readable, shortAddress } from '../src/lib/address';
import { renderMarkdown } from '../src/lib/markdown/render';

it('makes a short address of a title', () => {
	expect(shortAddress('  Où est-ce ? ')).toBe('ou-est-ce');
	expect(shortAddress('')).toBe('');
	expect(shortAddress('思考')).toBe('');
	expect(shortAddress('w'.repeat(80))).toHaveLength(60);
	expect(dashed('Don’t “Stop”')).toBe('dont-stop');
	expect([isAddress('draft-abcd2345'), isAddress(''), isAddress('draft-of-a-letter')]).toEqual([false, false, true]);
});

it('shows a pasted link so that it can be read, and keeps where it leads', () => {
	expect(readable('https://www.example.com/')).toBe('example.com');
	expect(readable('www.gutenberg.org/ebooks/5740')).toBe('gutenberg.org/ebooks/5740');
	const long = 'https://example.com/a/very/long/path/that/goes/on/and/on?with=things&and=more#at-the-end';
	expect(readable(long)).toBe('example.com/a/very/long/pat…-the-end');
	const { html } = renderMarkdown(`See ${long} and [these words](${long}).`);
	expect(html).toContain('>example.com/a/very/long/pat…-the-end</a>');
	expect(html).toContain('>these words</a>');
	expect(html.match(/href="https:\/\/example\.com\/a\/very\/long\/path\/that\/goes\/on\/and\/on\?with=things&amp;and=more#at-the-end"/g)).toHaveLength(2);
	expect(renderMarkdown('<https://a.b/"onclick="x>').html).not.toContain('"onclick');
});

it('does not name a heading like something on the page around it', () => {
	const { toc } = renderMarkdown('## Main\n\n## Main\n\n## Silence');
	expect(toc.map(({ id }) => id)).toEqual(['main-2', 'main-3', 'silence']);
});
