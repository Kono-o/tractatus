// @vitest-environment happy-dom
import { afterAll, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { essayExtensions } from '../src/lib/editor/extensions';
import { flattenCells } from '../src/lib/editor/table';
import { markdownToEditorHtml } from '../src/lib/markdown/editor-html';
import { docToMarkdown, type DocNode } from '../src/lib/markdown/serialize';
import { renderEssay, renderMarkdown } from '../src/lib/markdown/render';

const editor = new Editor({ extensions: essayExtensions(), element: document.createElement('div') });
afterAll(() => editor.destroy());

/** What a save followed by a reload does to an essay. */
function roundTrip(md: string): string {
	editor.commands.setContent(markdownToEditorHtml(md));
	return docToMarkdown(editor.getJSON() as DocNode);
}
/** What typing plain text and saving does. */
function typed(text: string): string {
	return docToMarkdown({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
}
const html = (md: string) => renderMarkdown(md).html;

describe('editor round trip', () => {
	const stable: Record<string, string> = {
		headings: '# One\n\n## Two {#custom-id}\n\nText',
		marks: '**bold** *italic* ~~gone~~ ==marked== H~2~O x^2^ <u>under</u> `code`',
		nested: '**bold with *italic* inside** and **==both==**',
		links: '[text](https://example.com/a_b) and <https://example.com/x>',
		'link with parens': '[wiki](<https://en.wikipedia.org/wiki/A_(b)>)',
		lists: '- one\n- two\n  - nested\n  - again\n- three\n\n1. first\n2. second',
		'ordered start': '4. four\n5. five',
		'two lists': '- a\n- b\n\n* c\n* d',
		tasks: '- [x] done\n- [ ] not done',
		quote: '> first\n>\n> second\n\nafter',
		code: '```js\nconst a = "<b>";\n\n  // $x$ **not bold**\n```',
		'fence in code': '````\n```\ninner\n```\n````',
		math: 'Inline $x^2 + y_1$ here\n\n$$\n\\int_0^1 x\\,dx\n$$',
		footnotes: 'A claim[^1] and another[^2].\n\n[^1]: The *source*.\n\n[^2]: More.',
		align: '::: center\nmiddle **bold**\n:::\n\n::: right\n## Heading\n:::',
		image: '![A cat](https://img.test/cat.png "Caption here")',
		rule: 'a\n\n---\n\nb',
		breaks: 'line one  \nline two',
		table: '| a | b |\n| --- | --- |\n| 1 | 2 |',
		'table alignment': '| a | b | c |\n| :---: | ---: | --- |\n| 1 | 2 | 3 |',
		'table contents': '| **a** | `x\\|y` |\n| --- | --- |\n| one<br>two | [l](https://e.com) \\| $x^2$ |\n|  | \\*  |'.replace('*  |', '* |'),
		'table with a picture': '| a |\n| --- |\n| ![x](https://img.test/x.png) |',
		'table between text': 'before\n\n| a |\n| --- |\n| 1 |\n\nafter',
		'table in a quote': '> | a |\n> | --- |\n> | 1 |',
		embeds: 'before\n\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\n\nhttps://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=x\n\n<https://youtu.be/dQw4w9WgXcQ>',
		cards: '::: card\n![](https://img.test/a.png)\n[A \\*page\\*](https://example.com/x "What it \\"says\\"")\n:::\n\n::: card\n[The Great Gatsby](/book/OL468431W "F. Scott Fitzgerald")\n:::',
		callouts: '> [!note]\n> Text with **marks**\n>\n> - and a list\n\n> [!warning] Mind the *gap*\n> Below.\n\n> [!toggle]- More\n> Hidden\n\n> [!tip]+ Open\n> Shown',
		spoilers: 'He ||dies at the **end**|| of it',
		'pictures in a row': '![a](https://img.test/a-800x600.webp "One")\n![b](https://img.test/b-600x600.webp)',
		'sized pictures': '![a](https://img.test/a.webp "One"){.wide}\n\n![](https://img.test/b.webp){.small}',
		mentions: 'With [@ada](/@ada) and `@media`',
		references: '::: card\n[On language](/@ada/on-language#q=We+must+be+silent. "We must be silent.")\n:::',
		'mid-word bold': '<b>a:</b>b and <b>"q"</b>x'
	};
	for (const [name, md] of Object.entries(stable)) {
		it(`keeps ${name}`, () => {
			expect(roundTrip(md)).toBe(md);
			expect(roundTrip(roundTrip(md))).toBe(md);
		});
	}

	it('brings tables to a shape markdown can hold', () => {
		// Merged cells and a missing header row, as a spreadsheet pastes them.
		editor.commands.setContent(flattenCells('<table><tbody><tr><td colspan="2">wide</td><td>c</td></tr><tr><td rowspan="2">tall</td><td>1</td><td>2</td></tr><tr><td><ul><li>x</li><li>y</li></ul></td><td>4</td></tr></tbody></table>'));
		expect(docToMarkdown(editor.getJSON() as DocNode)).toBe('| wide |  | c |\n| --- | --- | --- |\n| tall | 1 | 2 |\n|  | x<br>y | 4 |');
	});

	it('gives formulas in cells their bars back', () => {
		const doc = (...content: DocNode[]): DocNode => ({ type: 'doc', content: [{ type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableHeader', content: [{ type: 'paragraph', content }] }] }] }] });
		expect(docToMarkdown(doc({ type: 'inlineMath', attrs: { latex: '|x| + \\|y\\|' } }))).toContain('$\\vert x\\vert  + \\Vert y\\Vert$');
		for (const text of ['a|b', 'a\\|b', '\\', '|', '| --- |']) {
			for (const marks of [undefined, [{ type: 'code' }], [{ type: 'bold' }]]) {
				editor.commands.setContent(markdownToEditorHtml(docToMarkdown(doc({ type: 'text', text, marks }))));
				expect(editor.getText().trim(), text).toBe(text);
			}
		}
	});

	it('keeps rows and columns right while they are edited', () => {
		editor.commands.setContent(markdownToEditorHtml('| a | b |\n| --- | --- |\n| 1 | 2 |'));
		editor.commands.setTextSelection(4);
		editor.chain().alignColumn('right').addRowBefore().run();
		expect(docToMarkdown(editor.getJSON() as DocNode)).toBe('|  |  |\n| ---: | --- |\n| a | b |\n| 1 | 2 |');
		editor.chain().setTextSelection(4).deleteRow().run();
		expect(docToMarkdown(editor.getJSON() as DocNode)).toBe('| a | b |\n| ---: | --- |\n| 1 | 2 |');
	});

	it('moves blocks and list items past each other', () => {
		editor.commands.setContent(markdownToEditorHtml('one\n\n- a\n- b\n\ntwo'));
		const press = (key: string) => editor.view.someProp('handleKeyDown', (f) => f(editor.view, new KeyboardEvent('keydown', { key, altKey: true })));
		editor.commands.setTextSelection(2);
		press('ArrowDown');
		expect(docToMarkdown(editor.getJSON() as DocNode)).toBe('- a\n- b\n\none\n\ntwo');
		editor.commands.setTextSelection(3);
		press('ArrowDown');
		expect(docToMarkdown(editor.getJSON() as DocNode)).toBe('- b\n- a\n\none\n\ntwo');
		press('ArrowUp');
		expect(docToMarkdown(editor.getJSON() as DocNode)).toBe('- a\n- b\n\none\n\ntwo');
	});

	it('gives literal text back exactly as typed', () => {
		for (const text of [
			'1. not a list', '# not a heading', '- not a bullet', '> not a quote', '--- not a rule',
			'5 * 3 * 2 = 30', '*stars* and _unders_ and snake_case_name', 'costs $5 and $10', 'a $x$ b',
			'[not](a link)', '[^1] not a note', '~~no~~ ~no~ ^no^ ==no== `no`', '<b>no</b> <script>alert(1)</script>',
			'&amp; and &lt;', 'back\\slash \\* here', 'https://example.com/a_b_c is plain', 'me@example.com', '::: center', '+ plus', '2) two', '==='
		]) {
			const md = typed(text);
			editor.commands.setContent(markdownToEditorHtml(md));
			expect(editor.getText(), md).toBe(text);
			const page = document.createElement('div');
			page.innerHTML = html(md);
			expect(page.textContent?.trim(), md).toBe(text);
			expect(page.querySelector('a,strong,em,h1,li,blockquote,hr,sup,sub,mark,del,code,script'), md).toBeNull();
		}
	});

	it('moves whitespace out of marks and survives awkward neighbours', () => {
		const t = (text: string, ...marks: string[]) => ({ type: 'text', text, marks: marks.map((type) => ({ type })) });
		for (const nodes of [
			[t('a '), t('bold ', 'bold'), t('b')],
			[t('a', 'italic'), t('b', 'bold')],
			[t('x'), t('(y)', 'bold'), t('z')],
			[t('one ', 'bold'), t('two', 'bold', 'italic'), t(' three', 'italic')],
			[t('s', 'bold', 'strike', 'highlight'), t('t', 'strike')],
			[t('*', 'bold'), t('literal', 'italic')]
		]) {
			const md = docToMarkdown({ type: 'doc', content: [{ type: 'paragraph', content: nodes }] });
			editor.commands.setContent(markdownToEditorHtml(md));
			const page = document.createElement('div');
			page.innerHTML = html(md);
			const text = nodes.map((n) => n.text).join('');
			expect(editor.getText(), md).toBe(text);
			expect(page.textContent?.trim(), md).toBe(text);
		}
	});

	it('numbers a new footnote and leaves the cursor in it', () => {
		editor.commands.setContent('<p>Claim</p>');
		editor.commands.setTextSelection(6);
		editor.commands.insertFootnote();
		editor.commands.insertContent('Source');
		expect(docToMarkdown(editor.getJSON() as DocNode)).toBe('Claim[^1]\n\n[^1]: Source');
	});
});

describe('reader', () => {
	it('never emits markup the writer typed', () => {
		const page = document.createElement('div');
		page.innerHTML = html(
			[
				'<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '[x](javascript:alert(1))', '[x](JaVa&#115;cript:alert(1))',
				'![x](javascript:alert(1))', '![x" onerror="alert(1)](https://a.b/c.png)', '[x](https://a.b" onmouseover="alert(1))',
				'# <img src=x onerror=alert(1)> {#a"b}', '```"><script>\nalert(1)\n```', '[^"><script>]\n\n[^"><script>]: hi',
				'<u onclick=alert(1)>x</u>', '<https://a.b/"onclick="x>', '| <script> | b |\n| - | - |\n| 1 | 2 |'
			].join('\n\n')
		);
		expect(page.querySelector('script')).toBeNull();
		for (const el of page.querySelectorAll('*')) {
			for (const attr of el.getAttributeNames()) expect(attr).not.toMatch(/^on/i);
			expect(el.getAttribute('href') ?? '').not.toMatch(/^\s*(javascript|data|vbscript):/i);
		}
	});

	it('leaves notation inside code alone', () => {
		expect(html('```\n==a== $x$ [^1]\n```')).toContain('==a== $x$ [^1]');
		expect(html('`==a==`')).toContain('<code>==a==</code>');
	});

	it('links footnotes both ways and lists them in reading order', () => {
		const out = html('B[^b] A[^a] B again[^b] gone[^zz]\n\n[^a]: Note A\n[^b]: Note B');
		expect(out).toMatch(/<li id="fn-1">Note B .*<li id="fn-2">Note A/);
		expect(out).toContain('href="#fnref-1"');
		expect(out).toContain('id="fnref-1-2"');
		expect(out).toContain('[^zz]');
	});

	it('builds a table of contents with unique anchors', () => {
		const { toc, html: out } = renderMarkdown('# Intro\n\n## Why *this*\n\n## Why this\n\n#### deep');
		expect(toc).toEqual([
			{ id: 'intro', text: 'Intro', depth: 1 },
			{ id: 'why-this', text: 'Why this', depth: 2 },
			{ id: 'why-this-2', text: 'Why this', depth: 2 }
		]);
		expect(out).toContain('id="why-this-2"');
	});

	it('loads math and highlighting on demand', async () => {
		const { html: out, hasMath } = await renderEssay('$x^2$\n\n```js\nlet a = 1\n```\n\n```\nplain <b>\n```');
		expect(hasMath).toBe(true);
		expect(out).toContain('class="katex"');
		expect(out).toContain('hljs-keyword');
		expect(out).toContain('plain &lt;b&gt;');
	});

	it('leads from a name to its reader, wherever that is not something else', () => {
		expect(html('Ask @Ada, or (@bertrand).')).toContain('Ask <a href="/@ada">@Ada</a>, or (<a href="/@bertrand">@bertrand</a>).');
		expect(html('[@ada](/@ada)')).toContain('<p><a href="/@ada">@ada</a></p>');
		for (const other of ['`@ada`', 'me@example', 'see x/@ada', '@ab', '[about @ada](https://e.test)']) expect(html(other), other).not.toContain('href="/@');
	});
	it('says of a page here what it is and whose', () => {
		const card = (href: string, title = 'T') => html(`::: card\n[${title}](${href} "words")\n:::`);
		expect(card('/@ada/one')).toContain('<small>Essay by @ada</small>');
		expect(card('/@ada/one#q=words')).toMatch(/link-card--quoted.*Essay by @ada/);
		expect(card('/@ada/book/OL1W')).toMatch(/link-card--book.*Review by @ada/);
		expect(card('/@ada/one#comment-1', '@bob on One')).toMatch(/link-card--quoted.*<small>Comment<\/small>/);
		expect(card('/@ada')).toContain('<small>Reader</small>');
	});
});
