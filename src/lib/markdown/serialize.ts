/**
 * Editor document to markdown. It walks ProseMirror's JSON rather than its HTML, so every node and
 * mark has exactly one spelling and text that merely looks like markdown is escaped where — and
 * only where — it would otherwise be parsed.
 */
import { TABLE_LANG } from './editor-html';

export interface DocNode {
	type: string;
	attrs?: Record<string, any>;
	content?: DocNode[];
	marks?: { type: string; attrs?: Record<string, any> }[];
	text?: string;
}
type Mark = NonNullable<DocNode['marks']>[number];

const PAIRS: Record<string, [string, string]> = {
	bold: ['**', '**'],
	italic: ['*', '*'],
	strike: ['~~', '~~'],
	highlight: ['==', '=='],
	superscript: ['^', '^'],
	subscript: ['~', '~'],
	underline: ['<u>', '</u>'],
	spoiler: ['||', '||']
};
const TAGS: Record<string, [string, string]> = { bold: ['<b>', '</b>'], italic: ['<i>', '</i>'] };

function escapeText(text: string): string {
	return text
		.replace(/[\\`*[\]$~^]/g, '\\$&')
		.replace(/==/g, '\\=\\=')
		.replace(/(^|[^\p{L}\p{N}])_|_(?=[^\p{L}\p{N}]|$)/gu, (m) => m.replace('_', '\\_'))
		.replace(/<(?=[a-z/!?])/gi, '\\<')
		.replace(/&(?=#?\w+;)/g, '\\&')
		// GFM links bare addresses; one the writer left unlinked stays that way.
		.replace(/\b(https?|ftp):\/\//gi, '$1\\://')
		.replace(/\bwww\./gi, (m) => m.slice(0, -1) + '\\.')
		.replace(/(\w)@(?=\w)/g, '$1\\@')
		// Not with a backslash, which a table cell would need for itself.
		.replace(/\|\|/g, '&#124;&#124;');
}

/** Things that only mean something at the start of a line. */
function escapeLineStarts(text: string): string {
	return text
		.split('\n')
		.map((line) =>
			line
				.replace(/^[ \t]+/, '')
				.replace(/^(#{1,6}(?=\s|$)|>|[-+](?=\s|$)|-{2,}|=+\s*$|:::|\|)/, '\\$1')
				.replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2')
		)
		.join('\n');
}

function codeSpan(text: string): string {
	const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
	const fence = '`'.repeat(longest + 1);
	const pad = /^`|`$|^ .* $/.test(text) ? ' ' : '';
	return `${fence}${pad}${text}${pad}${fence}`;
}

function destination(url: string): string {
	return /[\s()<>]/.test(url) ? `<${url.replace(/[<>\n]/g, encodeURIComponent)}>` : url;
}

const same = (a: Mark, b: Mark) => a.type === b.type && JSON.stringify(a.attrs ?? {}) === JSON.stringify(b.attrs ?? {});
const without = (node: DocNode, mark: Mark): DocNode => ({ ...node, marks: node.marks?.filter((m) => !same(m, mark)) });
const isWord = (c: string) => /[\p{L}\p{N}]/u.test(c);
const isPunct = (c: string) => c !== '' && !isWord(c) && !/\s/.test(c);

function leaf(node: DocNode): string {
	switch (node.type) {
		case 'text':
			return escapeText(node.text ?? '');
		case 'hardBreak':
			return '  \n';
		case 'inlineMath':
			return node.attrs?.latex ? `$${String(node.attrs.latex).trim().replace(/\n/g, ' ')}$` : '';
		case 'footnoteRef':
			return `[^${node.attrs?.id}]`;
		case 'image':
			return image(node);
		default:
			return node.content ? inline(node.content) : '';
	}
}

function image(node: DocNode): string {
	const { src, alt, title } = node.attrs ?? {};
	if (!src) return '';
	const caption = title ? ` "${String(title).replace(/["\\]/g, '\\$&')}"` : '';
	const size = node.attrs?.size ? `{.${node.attrs.size}}` : '';
	return `![${String(alt ?? '').replace(/[[\]\\]/g, '\\$&').replace(/\n/g, ' ')}](${destination(src)}${caption})${size}`;
}

/** Wraps the longest run sharing a mark first, so marks nest instead of overlapping. */
function inline(nodes: DocNode[], before = '', after = ''): string {
	let out = '';
	for (let i = 0; i < nodes.length; ) {
		const marks = nodes[i].marks ?? [];
		const code = marks.find((m) => m.type === 'code');
		if (code && marks.length === 1) {
			let text = '';
			while (i < nodes.length && nodes[i].marks?.length === 1 && nodes[i].marks![0].type === 'code') {
				text += nodes[i].text ?? '';
				i++;
			}
			out += codeSpan(text);
			continue;
		}
		if (!marks.length) {
			out += leaf(nodes[i]);
			i++;
			continue;
		}

		let mark = marks[0];
		let end = i;
		for (const candidate of marks) {
			if (candidate.type === 'code') continue;
			let j = i;
			while (j < nodes.length && nodes[j].marks?.some((m) => same(m, candidate))) j++;
			if (j > end) {
				end = j;
				mark = candidate;
			}
		}

		const run = nodes.slice(i, end).map((n) => without(n, mark));
		const prev = out.slice(-1) || before;
		const following = nodes[end]?.text?.[0] ?? (nodes[end] ? ' ' : after);
		const nextIsMarked = Boolean(nodes[end]?.marks?.some((m) => m.type === 'bold' || m.type === 'italic'));
		out += wrap(mark, run, prev, following, nextIsMarked);
		i = end;
	}
	return out;
}

function wrap(mark: Mark, run: DocNode[], prev: string, next: string, nextIsMarked: boolean): string {
	if (mark.type === 'link') {
		const href = String(mark.attrs?.href ?? '');
		const text = run.map((n) => n.text ?? '').join('');
		if (text === href && /^https?:\/\/[^\s<>]+$/.test(href) && run.every((n) => !n.marks?.length)) return `<${href}>`;
		const body = inline(run);
		if (!href || !body.trim()) return body;
		return `[${body}](${destination(href)})`;
	}

	const pair = PAIRS[mark.type];
	if (!pair) return inline(run, prev, next);

	// Delimiters may not touch whitespace, so it moves outside the mark.
	const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(inline(run, '*', '*'))!;
	if (!core) return lead + trail;

	let [open, close] = pair;
	const tags = TAGS[mark.type];
	if (tags) {
		const cannotOpen = !lead && isWord(prev) && isPunct(core[0]);
		const cannotClose = !trail && isWord(next) && isPunct(core.slice(-1));
		const collides =
			(!lead && prev === '*') || (!trail && nextIsMarked) || core.startsWith('*') || core.endsWith('*');
		if (cannotOpen || cannotClose || collides) [open, close] = tags;
	}
	return `${lead}${open}${core}${close}${trail}`;
}

const indent = (text: string, by: string, first = '') =>
	text
		.split('\n')
		.map((line, i) => (i === 0 ? first + line : line ? by + line : line))
		.join('\n');

function list(node: DocNode, alternate: boolean): string {
	let n = Number(node.attrs?.start ?? 1);
	const items = node.content ?? [];
	const loose = items.some((item) => (item.content ?? []).filter((c) => c.type === 'paragraph').length > 1);
	return items
		.map((item) => {
			let marker = alternate ? '* ' : '- ';
			if (node.type === 'orderedList') marker = `${n++}${alternate ? ')' : '.'} `;
			const box = node.type === 'taskList' ? `[${item.attrs?.checked ? 'x' : ' '}] ` : '';
			const body = blocks(item.content ?? [], loose ? '\n\n' : '\n');
			return indent(body, ' '.repeat(marker.length), marker + box).trimEnd();
		})
		.join(loose ? '\n\n' : '\n');
}

/** `|` ends a cell wherever it stands, so formulas spell it out and everything else escapes it. */
function forCell(node: DocNode): DocNode {
	if (node.type === 'inlineMath') {
		const latex = String(node.attrs?.latex ?? '').replace(/\\\|/g, '\\Vert ').replace(/\|/g, '\\vert ');
		return { ...node, attrs: { ...node.attrs, latex } };
	}
	// `a\|b` in code cannot be written in a cell at all; it survives as plain text.
	if (node.text?.includes('\\|')) return { ...node, marks: node.marks?.filter((m) => m.type !== 'code') };
	return node.content ? { ...node, content: node.content.map(forCell) } : node;
}

function cellText(cell: DocNode): string {
	return (cell.content ?? [])
		.map((p) => inline((p.content ?? []).map(forCell)).trim())
		.join('  \n')
		.replace(/^(?:\s*\n)+|(?:\s*\n)+\s*$/g, '')
		.replace(/ *\n/g, '<br>')
		.replace(/\|/g, '\\|')
		.trim();
}

function table(node: DocNode): string {
	const grid: string[][] = [];
	const aligns: string[] = [];
	(node.content ?? []).forEach((row, y) => {
		grid[y] ??= [];
		let x = 0;
		for (const cell of row.content ?? []) {
			// Pasted tables may have merged cells. Markdown has none, so what they covered is left empty.
			while (grid[y][x] !== undefined) x++;
			const { colspan = 1, rowspan = 1, align } = cell.attrs ?? {};
			for (let dy = 0; dy < rowspan; dy++) for (let dx = 0; dx < colspan; dx++) (grid[y + dy] ??= [])[x + dx] = dx || dy ? '' : cellText(cell);
			aligns[x] ??= align ?? '';
			x += colspan;
		}
	});
	const width = Math.max(0, ...grid.map((row) => row.length));
	if (!width) return '';
	const rule: Record<string, string> = { left: ':---', center: ':---:', right: '---:' };
	const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
	const lines = grid.map((row) => line(Array.from({ length: width }, (_, x) => row[x] ?? '')));
	lines.splice(1, 0, line(Array.from({ length: width }, (_, x) => rule[aligns[x]] ?? '---')));
	return lines.join('\n');
}

const quoted = (text: string) =>
	text
		.split('\n')
		.map((line) => (line ? `> ${line}` : '>'))
		.join('\n');

function card({ href, title, description, image: picture }: Record<string, any>): string {
	const about = description ? ` "${String(description).replace(/\s+/g, ' ').replace(/["\\]/g, '\\$&')}"` : '';
	return `::: card\n${picture ? `![](${destination(picture)})\n` : ''}[${escapeText(String(title || href)).replace(/\s+/g, ' ')}](${destination(href)}${about})\n:::`;
}

function block(node: DocNode, alternate: boolean): string {
	switch (node.type) {
		case 'embed':
			return String(node.attrs?.url ?? '');
		case 'card':
			return node.attrs?.href ? card(node.attrs) : '';
		case 'gallery':
			return (node.content ?? []).map((n) => image({ ...n, attrs: { ...n.attrs, size: null } })).filter(Boolean).join('\n');
		case 'callout': {
			const [title, ...body] = node.content ?? [];
			const { kind, fold } = node.attrs ?? {};
			const name = inline(title?.content ?? []).trim().replace(/\s*\n/g, ' ');
			const text = blocks(body);
			return quoted(`[!${kind}]${fold === 'shut' ? '-' : fold === 'open' ? '+' : ''}${name ? ` ${name}` : ''}${text ? `\n${text}` : ''}`);
		}
		case 'table':
			return table(node);
		case 'paragraph':
		case 'heading': {
			let text = inline(node.content ?? []).trim();
			if (!text) return '';
			if (node.type === 'heading') {
				const id = node.attrs?.id ? ` {#${node.attrs.id}}` : '';
				text = `${'#'.repeat(node.attrs?.level ?? 1)} ${text.replace(/\s*\n/g, ' ')}${id}`;
			} else {
				text = escapeLineStarts(text);
			}
			const align = node.attrs?.textAlign;
			return align === 'center' || align === 'right' ? `::: ${align}\n${text}\n:::` : text;
		}
		case 'bulletList':
		case 'orderedList':
		case 'taskList':
			return list(node, alternate);
		case 'blockquote':
			return quoted(blocks(node.content ?? []));
		case 'codeBlock': {
			const text = (node.content ?? []).map((c) => c.text ?? '').join('');
			if (node.attrs?.language === TABLE_LANG) return text;
			const longest = Math.max(2, ...(text.match(/`{3,}/g) ?? []).map((run) => run.length));
			const fence = '`'.repeat(longest + 1);
			return `${fence}${node.attrs?.language ?? ''}\n${text}\n${fence}`;
		}
		case 'horizontalRule':
			return '---';
		case 'image':
			return image(node);
		case 'blockMath':
			return node.attrs?.latex ? `$$\n${String(node.attrs.latex).trim()}\n$$` : '';
		case 'footnoteDef':
			return `[^${node.attrs?.id}]: ${inline(node.content ?? []).trim().replace(/\s*\n/g, ' ')}`;
		default:
			return node.content ? blocks(node.content) : '';
	}
}

function blocks(nodes: DocNode[], separator = '\n\n'): string {
	const parts: string[] = [];
	let previousList = '';
	let alternate = false;
	for (const node of nodes) {
		// Two sibling lists of one kind would merge when read back; a different marker keeps them apart.
		const isList = /List$/.test(node.type);
		alternate = isList && node.type === previousList ? !alternate : false;
		const text = block(node, alternate);
		if (!text) continue;
		previousList = isList ? node.type : '';
		parts.push(text);
	}
	return parts.join(separator);
}

export function docToMarkdown(doc: DocNode): string {
	return blocks(doc.content ?? []).trim();
}
