/**
 * The one definition of what an essay's markdown means. The reader and the editor both parse with
 * this lexer and differ only in the HTML they produce, so a construct cannot mean one thing while
 * writing and another once published.
 *
 * Beyond GFM: ==highlight==, ^sup^, ~sub~, <u>underline</u>, $math$ and $$math$$, footnotes,
 * `::: center` blocks and `## Heading {#id}`. Raw HTML is not part of the language: it is lexed as
 * text and therefore escaped, which is what makes the output safe without a sanitiser.
 */
import { Marked, type Token, type Tokens, type TokenizerAndRendererExtension } from 'marked';

export interface HeadingToken extends Tokens.Heading {
	anchor?: string;
}
export interface MathToken extends Tokens.Generic {
	type: 'inlineMath' | 'blockMath';
	latex: string;
}
export interface AlignToken extends Tokens.Generic {
	type: 'align';
	align: 'left' | 'center' | 'right';
	tokens: Token[];
}
export interface FootnoteToken extends Tokens.Generic {
	type: 'footnoteRef' | 'footnoteDef';
	id: string;
	tokens?: Token[];
}

/** An inline span with fixed delimiters whose content is itself inline markdown. */
function span(name: string, open: string, pattern: RegExp): TokenizerAndRendererExtension {
	return {
		name,
		level: 'inline',
		start: (src) => {
			const at = src.indexOf(open);
			return at < 0 ? undefined : at;
		},
		tokenizer(src) {
			const match = pattern.exec(src);
			if (!match) return undefined;
			return { type: name, raw: match[0], tokens: this.lexer.inlineTokens(match[1]) };
		}
	};
}

// Block `start` hooks only look after a newline: marked calls them with the first character already
// cut off, so `^` would match in the middle of an escaped line.
export const extensions: TokenizerAndRendererExtension[] = [
	span('highlight', '==', /^==(?![\s=])((?:[^=]|=(?!=))*[^\s=])==(?!=)/),
	span('superscript', '^', /^\^(?!\s)([^^\n]*[^^\s])\^/),
	span('subscript', '~', /^~(?![~\s])([^~\n]*[^~\s])~(?!~)/),
	span('underline', '<u>', /^<u>([\s\S]*?)<\/u>/i),
	// The serialiser falls back to these where `**`/`*` cannot open or close (e.g. "**a:**b").
	span('strong', '<b>', /^<b>([\s\S]*?)<\/b>/i),
	span('em', '<i>', /^<i>([\s\S]*?)<\/i>/i),
	{
		name: 'br',
		level: 'inline',
		start: (src) => {
			const at = src.search(/<br/i);
			return at < 0 ? undefined : at;
		},
		tokenizer(src) {
			const match = /^<br\s*\/?>/i.exec(src);
			return match ? { type: 'br', raw: match[0] } : undefined;
		}
	},
	{
		name: 'inlineMath',
		level: 'inline',
		start: (src) => {
			const at = src.indexOf('$');
			return at < 0 ? undefined : at;
		},
		tokenizer(src) {
			// Pandoc's rule: no space inside the dollars and no digit after them, so "$5 and $10" is money.
			const match =
				/^\$\$([^$]+)\$\$/.exec(src) ?? /^\$(?![\s$])((?:\\.|[^$\\\n])*?(?:\\.|[^\s$\\]))\$(?![\d$])/.exec(src);
			return match ? { type: 'inlineMath', raw: match[0], latex: match[1].trim() } : undefined;
		}
	},
	{
		name: 'footnoteRef',
		level: 'inline',
		start: (src) => {
			const at = src.indexOf('[^');
			return at < 0 ? undefined : at;
		},
		tokenizer(src) {
			const match = /^\[\^([^\]\s]+)\](?!:)/.exec(src);
			return match ? { type: 'footnoteRef', raw: match[0], id: match[1] } : undefined;
		}
	},
	{
		name: 'footnoteDef',
		level: 'block',
		start: (src) => {
			const at = src.search(/\n\[\^[^\]\s]+\]:/);
			return at < 0 ? undefined : at;
		},
		tokenizer(src) {
			const match = /^\[\^([^\]\s]+)\]:[ \t]*((?:[^\n]|\n(?!\[\^|\n))*)(?:\n+|$)/.exec(src);
			if (!match) return undefined;
			return { type: 'footnoteDef', raw: match[0], id: match[1], tokens: this.lexer.inlineTokens(match[2].trim()) };
		}
	},
	{
		name: 'blockMath',
		level: 'block',
		start: (src) => {
			const at = src.search(/\n\$\$/);
			return at < 0 ? undefined : at;
		},
		tokenizer(src) {
			const match = /^\$\$[ \t]*\n?([\s\S]*?)\n?[ \t]*\$\$[ \t]*(?:\n+|$)/.exec(src);
			return match ? { type: 'blockMath', raw: match[0], latex: match[1].trim() } : undefined;
		}
	},
	{
		name: 'align',
		level: 'block',
		start: (src) => {
			const at = src.search(/\n:::/);
			return at < 0 ? undefined : at;
		},
		tokenizer(src) {
			const match = /^:::[ \t]*(left|center|right)[ \t]*\n([\s\S]*?)\n?[ \t]*:::[ \t]*(?:\n+|$)/.exec(src);
			if (!match) return undefined;
			return { type: 'align', raw: match[0], align: match[1], tokens: this.lexer.blockTokens(match[2], []) };
		}
	}
];

/** A fresh parser: each caller adds its own renderer, and marked instances are mutable. */
export function createMarked(): Marked {
	return new Marked({
		gfm: true,
		breaks: true,
		extensions,
		tokenizer: {
			html: () => undefined,
			tag: () => undefined,
			heading(src) {
				const match = /^ {0,3}(#{1,6})(?=[ \t]|\n|$)([^\n]*)(?:\n+|$)/.exec(src);
				if (!match) return undefined;
				let text = match[2].trim().replace(/(?:^|[ \t])#+$/, '').trim();
				let anchor: string | undefined;
				text = text.replace(/\s*\{#([A-Za-z][\w-]*)\}$/, (_m, id: string) => {
					anchor = id;
					return '';
				});
				const token: HeadingToken = {
					type: 'heading',
					raw: match[0],
					depth: match[1].length,
					text,
					anchor,
					tokens: this.lexer.inline(text)
				};
				return token;
			}
		}
	});
}

export function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
export function decodeEntities(value: string): string {
	return value.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_m, name: string) => ENTITIES[name]);
}

/** Only destinations that navigate or mail. Anything else (javascript:, data:, …) is refused. */
export function safeHref(raw: string): string | null {
	const href = decodeEntities(raw).trim();
	// eslint-disable-next-line no-control-regex
	if (/[\u0000-\u001f\u007f]/.test(href)) return null;
	if (/^(https?:\/\/|mailto:|tel:)/i.test(href)) return href;
	if (/^(#|\/(?!\/))/.test(href)) return href;
	// A bare "example.com/page" is what people type; a scheme we do not know is not.
	if (/^[\w-]+(\.[\w-]+)+([/?#:]|$)/.test(href)) return `https://${href}`;
	return null;
}

export function safeImage(raw: string): string | null {
	const src = decodeEntities(raw).trim();
	return /^https:\/\/[^\s]+$/i.test(src) ? src : null;
}

/** Text of a token tree with all notation removed — for anchors and the table of contents. */
export function plainText(tokens: Token[] | undefined): string {
	return (tokens ?? [])
		.map((token) => {
			if (token.type === 'footnoteRef') return '';
			if (token.type === 'inlineMath') return (token as MathToken).latex;
			if (token.type === 'br') return ' ';
			if ('tokens' in token && token.tokens) return plainText(token.tokens);
			return 'text' in token ? decodeEntities(String(token.text)) : '';
		})
		.join('');
}

export function headingAnchor(text: string): string {
	return (
		text
			.replace(/^\s*\d+(?:\.\d+)*\.?\s+/, '')
			.trim()
			.toLowerCase()
			.replace(/[^\p{L}\p{N}]+/gu, '-')
			.replace(/^-+|-+$/g, '') || 'section'
	);
}
