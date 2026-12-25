/** Markdown to the HTML the editor's schema parses. The inverse is `serialize.ts`. */
import type { Token, Tokens } from 'marked';
import {
	createMarked,
	escapeHtml,
	safeHref,
	safeImage,
	type AlignToken,
	type FootnoteToken,
	type HeadingToken,
	type MathToken
} from './grammar';

/** A table with something in it the editor's cells cannot hold travels as a text block and comes back out untouched. */
export const TABLE_LANG = 'markdown-table';

const asText = (raw: string) => `<pre><code class="language-${TABLE_LANG}">${escapeHtml(raw.trimEnd())}</code></pre>`;
/** Pictures are blocks in the editor, and a cell holds lines of text. */
const hasOnlyText = (tokens: Token[]): boolean => tokens.every((t) => t.type !== 'image' && (!('tokens' in t) || !t.tokens || hasOnlyText(t.tokens)));

export function markdownToEditorHtml(source: string): string {
	const md = createMarked();
	let align: string | null = null;
	const style = () => (align && align !== 'left' ? ` style="text-align:${align}"` : '');
	const tag =
		(name: string) =>
		(t: Tokens.Generic): string =>
			`<${name}>${md.Parser.parseInline(t.tokens ?? [], md.defaults)}</${name}>`;

	md.use({
		extensions: [
			{ name: 'highlight', renderer: tag('mark') },
			{ name: 'superscript', renderer: tag('sup') },
			{ name: 'subscript', renderer: tag('sub') },
			{ name: 'underline', renderer: tag('u') },
			{
				name: 'inlineMath',
				renderer: (t) => `<span data-type="inline-math" data-latex="${escapeHtml((t as MathToken).latex)}"></span>`
			},
			{
				name: 'blockMath',
				renderer: (t) => `<div data-type="block-math" data-latex="${escapeHtml((t as MathToken).latex)}"></div>`
			},
			{
				name: 'align',
				renderer: (t) => {
					const outer = align;
					align = (t as AlignToken).align;
					const html = md.parser((t as AlignToken).tokens);
					align = outer;
					return html;
				}
			},
			{ name: 'footnoteRef', renderer: (t) => `<sup data-footnote-ref="${escapeHtml((t as FootnoteToken).id)}"></sup>` },
			{
				name: 'footnoteDef',
				renderer: (t) =>
					`<div data-footnote-def="${escapeHtml((t as FootnoteToken).id)}">${md.Parser.parseInline((t as FootnoteToken).tokens ?? [], md.defaults)}</div>`
			}
		],
		renderer: {
			heading(token) {
				const { depth, anchor, tokens } = token as HeadingToken;
				const id = anchor ? ` id="${escapeHtml(anchor)}"` : '';
				return `<h${depth}${id}${style()}>${this.parser.parseInline(tokens)}</h${depth}>`;
			},
			paragraph(token) {
				return `<p${style()}>${this.parser.parseInline(token.tokens)}</p>`;
			},
			link(token) {
				const href = safeHref(token.href);
				const body = this.parser.parseInline(token.tokens);
				return href ? `<a href="${escapeHtml(href)}">${body}</a>` : body;
			},
			image(token) {
				const src = safeImage(token.href);
				if (!src) return escapeHtml(token.raw);
				const title = token.title ? ` title="${escapeHtml(token.title)}"` : '';
				return `<img src="${escapeHtml(src)}" alt="${escapeHtml(token.text)}"${title}>`;
			},
			code(token) {
				const lang = (token.lang ?? '').trim().split(/\s+/)[0].replace(/[^\w+#-]/g, '');
				return `<pre><code${lang ? ` class="language-${lang}"` : ''}>${escapeHtml(token.text)}</code></pre>`;
			},
			table(token) {
				if (!hasOnlyText([...token.header, ...token.rows.flat()].flatMap((c) => c.tokens))) return asText(token.raw);
				const cell = (c: Tokens.TableCell, name: 'th' | 'td') =>
					`<${name}${c.align ? ` align="${c.align}"` : ''}><p>${this.parser.parseInline(c.tokens)}</p></${name}>`;
				return `<table><tbody><tr>${token.header.map((c) => cell(c, 'th')).join('')}</tr>${token.rows
					.map((row) => `<tr>${row.map((c) => cell(c, 'td')).join('')}</tr>`)
					.join('')}</tbody></table>`;
			},
			list(token) {
				const task = token.items.some((item) => item.task);
				const body = token.items
					.map((item) => {
						const tokens = item.tokens.filter((t) => t.type !== 'checkbox');
						for (const t of tokens) {
							if ('tokens' in t && t.tokens) t.tokens = t.tokens.filter((c) => c.type !== 'checkbox');
						}
						const attrs = task ? ` data-type="taskItem" data-checked="${item.checked === true}"` : '';
						return `<li${attrs}>${this.parser.parse(tokens)}</li>`;
					})
					.join('');
				if (task) return `<ul data-type="taskList">${body}</ul>`;
				if (!token.ordered) return `<ul>${body}</ul>`;
				const start = typeof token.start === 'number' && token.start !== 1 ? ` start="${token.start}"` : '';
				return `<ol${start}>${body}</ol>`;
			}
		}
	});

	return md.parse((source ?? '').replace(/\r\n?/g, '\n'), { async: false });
}
