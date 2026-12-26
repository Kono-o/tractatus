/**
 * Markdown to reader HTML. Runs identically on the server and in the browser, so a shared link
 * arrives as a finished page and hydration changes nothing.
 */
import type { Token, Tokens } from 'marked';
import { cardHtml, embedHtml } from './embeds';
import {
	CALLOUT_NAMES,
	addressOf,
	createMarked,
	escapeHtml,
	headingAnchor,
	picturesOf,
	plainText,
	safeHref,
	safeImage,
	type AlignToken,
	type CalloutToken,
	type CardToken,
	type FootnoteToken,
	type HeadingToken,
	type MathToken,
	type PictureSize
} from './grammar';
import { readable } from '$lib/address';
import { pictureSize, srcset } from '$lib/pictures';

export interface TocEntry {
	id: string;
	text: string;
	depth: number;
}

export interface RenderedEssay {
	html: string;
	toc: TocEntry[];
	hasMath: boolean;
}

/** KaTeX and highlight.js are most of the weight of a reader page, and most essays need neither. */
export interface RenderTools {
	math?: (latex: string, display: boolean) => string;
	highlight?: (code: string, lang: string) => { html: string; lang: string };
}

const COPY_ICON =
	'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';

/** What the page around an essay goes by. A heading called “Main” must not be mistaken for it. */
const TAKEN = ['main', 'grain', 'soft', 'favicon', 'account-menu', 'create-menu'];

export function renderMarkdown(source: string, tools: RenderTools = {}): RenderedEssay {
	const toc: TocEntry[] = [];
	const usedIds = new Set(TAKEN);
	const notes = new Map<string, FootnoteToken>();
	const order: string[] = [];
	const refCounts = new Map<string, number>();
	let hasMath = false;

	const md = createMarked();
	const tokens = md.lexer((source ?? '').replace(/\r\n?/g, '\n'));
	md.walkTokens(tokens, (token) => {
		if (token.type === 'footnoteDef') notes.set((token as FootnoteToken).id, token as FootnoteToken);
	});

	const math = (latex: string, display: boolean) => {
		hasMath = true;
		return tools.math ? tools.math(latex, display) : `<code>${escapeHtml(latex)}</code>`;
	};

	const tag =
		(name: string) =>
		(token: Tokens.Generic): string =>
			`<${name}>${md.Parser.parseInline(token.tokens ?? [], md.defaults)}</${name}>`;

	const figure = (image: Tokens.Image, size: PictureSize, beside: boolean) => {
		const caption = image.title ? `<figcaption>${escapeHtml(image.title)}</figcaption>` : '';
		const shape = beside ? pictureSize(image.href) : null;
		// Each takes the share of the row that makes them equally tall.
		const share = shape ? ` style="flex:${+(shape.width / shape.height).toFixed(3)}"` : '';
		return `<figure${size ? ` class="is-${size}"` : ''}${share}>${md.Parser.parseInline([image], md.defaults)}${caption}</figure>`;
	};

	const withRenderer = (name: string, renderer: (token: Tokens.Generic) => string) => ({ name, renderer });

	md.use({
		extensions: [
			withRenderer('highlight', tag('mark')),
			withRenderer('superscript', tag('sup')),
			withRenderer('subscript', tag('sub')),
			withRenderer('underline', tag('u')),
			// Focus alone uncovers it, so it opens without a script too.
			withRenderer('spoiler', (t) => `<span class="spoiler" role="button" tabindex="0" aria-label="Spoiler. Press to read it">${md.Parser.parseInline(t.tokens ?? [], md.defaults)}</span>`),
			withRenderer('callout', (t) => {
				const { kind, fold, title, tokens: inner } = t as CalloutToken;
				const name = md.Parser.parseInline(title, md.defaults) || CALLOUT_NAMES[kind];
				const body = md.parser(inner);
				if (fold) return `<details class="callout callout--${kind}"${fold === 'open' ? ' open' : ''}><summary class="callout-title">${name}</summary>${body}</details>\n`;
				return `<aside class="callout callout--${kind}"><p class="callout-title">${name}</p>${body}</aside>\n`;
			}),
			withRenderer('card', (t) => `${cardHtml(t as CardToken)}\n`),
			withRenderer('inlineMath', (t) => math((t as MathToken).latex, false)),
			withRenderer('blockMath', (t) => `<div class="math-block">${math((t as MathToken).latex, true)}</div>`),
			withRenderer('align', (t) => {
				const { align, tokens: inner } = t as AlignToken;
				return `<div class="align-${align}">${md.parser(inner)}</div>`;
			}),
			withRenderer('footnoteDef', () => ''),
			withRenderer('footnoteRef', (t) => {
				const { id, raw } = t as FootnoteToken;
				if (!notes.has(id)) return escapeHtml(raw);
				if (!order.includes(id)) order.push(id);
				const n = order.indexOf(id) + 1;
				const count = (refCounts.get(id) ?? 0) + 1;
				refCounts.set(id, count);
				const anchor = count === 1 ? `fnref-${n}` : `fnref-${n}-${count}`;
				return `<sup class="fn-ref"><a href="#fn-${n}" id="${anchor}" aria-label="Footnote ${n}">${n}</a></sup>`;
			})
		],
		renderer: {
			heading(token) {
				const { depth, tokens: inner, anchor } = token as HeadingToken;
				const text = plainText(inner);
				const base = anchor ?? headingAnchor(text);
				let id = base;
				for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
				usedIds.add(id);
				if (depth <= 3 && text.trim()) toc.push({ id, text: text.trim(), depth });
				return `<h${depth} id="${escapeHtml(id)}">${this.parser.parseInline(inner)}</h${depth}>\n`;
			},
			link(token) {
				const href = safeHref(token.href);
				const external = /^https?:/i.test(href ?? '');
				// An address that was only pasted is shown as one can read it.
				const body = external && /^(https?:\/\/|www\.)\S+$/i.test(token.text) ? escapeHtml(readable(token.text)) : this.parser.parseInline(token.tokens);
				if (!href) return body;
				const title = token.title ? ` title="${escapeHtml(token.title)}"` : '';
				return `<a href="${escapeHtml(href)}"${title}${external ? ' target="_blank" rel="noopener noreferrer nofollow ugc"' : ''}>${body}</a>`;
			},
			image(token) {
				const src = safeImage(token.href);
				if (!src) return escapeHtml(token.text);
				const size = pictureSize(src);
				const set = srcset(src);
				return (
					`<img src="${escapeHtml(src)}"${set ? ` srcset="${escapeHtml(set)}" sizes="(max-width: 720px) 100vw, 42rem"` : ''}${size ? ` width="${size.width}" height="${size.height}"` : ''}` +
					` alt="${escapeHtml(token.text)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
				);
			},
			paragraph(token) {
				const pictures = picturesOf(token.tokens);
				if (pictures?.length === 1) return `${figure(pictures[0].image, pictures[0].size, false)}\n`;
				if (pictures) return `<div class="gallery">${pictures.map(({ image }) => figure(image, null, true)).join('')}</div>\n`;
				const address = addressOf(token.tokens);
				const embed = address && embedHtml(address);
				if (embed) return `${embed}\n`;
				return `<p>${this.parser.parseInline(token.tokens)}</p>\n`;
			},
			code(token) {
				const wanted = (token.lang ?? '').trim().split(/\s+/)[0].replace(/[^\w+#-]/g, '');
				const done = tools.highlight?.(token.text, wanted) ?? { html: escapeHtml(token.text), lang: wanted };
				const lang = escapeHtml(done.lang);
				return (
					`<div class="code-block-wrap"><div class="code-block-header"><span class="code-block-lang">${lang}</span>` +
					`<button type="button" class="code-block-copy" aria-label="Copy code">${COPY_ICON}</button></div>` +
					`<pre tabindex="0"><code class="hljs">${done.html}</code></pre></div>\n`
				);
			},
			table(token) {
				const row = (cells: Tokens.TableCell[], cell: 'th' | 'td') =>
					`<tr>${cells
						.map((c) => `<${cell}${c.align ? ` class="align-${c.align}"` : ''}>${this.parser.parseInline(c.tokens)}</${cell}>`)
						.join('')}</tr>`;
				return `<div class="table-wrap" tabindex="0"><table><thead>${row(token.header, 'th')}</thead><tbody>${token.rows
					.map((r) => row(r, 'td'))
					.join('')}</tbody></table></div>\n`;
			}
		}
	});

	let html = md.parser(tokens as Token[]);

	if (order.length) {
		// Rendering a note may reference another, so this walks a list that can grow.
		let items = '';
		for (let i = 0; i < order.length; i++) {
			const note = notes.get(order[i]);
			const body = md.Parser.parseInline(note?.tokens ?? [], md.defaults);
			items += `<li id="fn-${i + 1}">${body} <a class="fn-back" href="#fnref-${i + 1}" aria-label="Back to text">↩</a></li>`;
		}
		html += `<section class="footnotes" aria-label="Footnotes"><ol>${items}</ol></section>`;
	}

	return { html, toc, hasMath };
}

let mathTool: RenderTools['math'];
let highlightTool: RenderTools['highlight'];

/** Loads only what this essay needs, then renders. */
export async function renderEssay(source: string): Promise<RenderedEssay> {
	const wantsMath = /\$[^\s]/.test(source) || source.includes('$$');
	const wantsCode = /(^|\n)\s*(```|~~~)/.test(source);
	await Promise.all([
		wantsMath && !mathTool
			? import('katex').then(({ default: katex }) => {
					mathTool = (latex, display) =>
						katex.renderToString(latex, { displayMode: display, throwOnError: false, output: 'htmlAndMathml' });
				})
			: null,
		wantsCode && !highlightTool
			? import('highlight.js/lib/common').then(({ default: hljs }) => {
					highlightTool = (code, lang) => {
						// Auto-detection labels prose as "ini" and poetry as "sql"; only trust a named language.
						if (!lang || !hljs.getLanguage(lang)) return { html: escapeHtml(code), lang };
						return { html: hljs.highlight(code, { language: lang, ignoreIllegals: true }).value, lang };
					};
				})
			: null
	]);
	return renderMarkdown(source, { math: mathTool, highlight: highlightTool });
}
