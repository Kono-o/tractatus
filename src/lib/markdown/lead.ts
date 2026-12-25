/**
 * The opening of an essay as it appears on a card: emphasis, quotes and highlights survive; links,
 * images, notes and headings flatten, because the card itself is one link.
 */
import type { Tokens } from 'marked';
import { createMarked, escapeHtml, type AlignToken, type MathToken } from './grammar';

const md = createMarked();
const wrap = (name: string) => (t: Tokens.Generic) => `<${name}>${md.Parser.parseInline(t.tokens ?? [], md.defaults)}</${name}>`;

md.use({
	extensions: [
		{ name: 'highlight', renderer: wrap('mark') },
		{ name: 'superscript', renderer: wrap('sup') },
		{ name: 'subscript', renderer: wrap('sub') },
		{ name: 'underline', renderer: wrap('u') },
		{ name: 'inlineMath', renderer: (t) => `<i>${escapeHtml((t as MathToken).latex)}</i>` },
		{ name: 'blockMath', renderer: () => '' },
		{ name: 'align', renderer: (t) => md.parser((t as AlignToken).tokens) },
		{ name: 'footnoteDef', renderer: () => '' },
		{ name: 'footnoteRef', renderer: () => '' }
	],
	renderer: {
		heading(token) {
			return `<p>${this.parser.parseInline(token.tokens)}</p>`;
		},
		link(token) {
			return this.parser.parseInline(token.tokens);
		},
		image: () => '',
		checkbox: () => '',
		code: (token) => `<p><code>${escapeHtml(token.text.slice(0, 200))}</code></p>`,
		table: () => ''
	}
});

export const renderLead = (source: string): string => md.parse(source.replace(/\r\n?/g, '\n'), { async: false });
