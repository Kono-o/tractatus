import type { Extensions } from '@tiptap/core';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin } from '@tiptap/pm/state';
import { TableMap } from '@tiptap/pm/tables';

declare module '@tiptap/core' {
	interface Commands<ReturnType> {
		alignColumn: { alignColumn: (align: 'left' | 'center' | 'right') => ReturnType };
	}
}

/** A pasted cell may hold lists, headings or pictures. Left alone, those would tear the table apart. */
export function flattenCells(html: string): string {
	if (!/<t[dh][\s>]/i.test(html)) return html;
	const page = new DOMParser().parseFromString(html, 'text/html');
	const BLOCKS = 'p,div,li,h1,h2,h3,h4,h5,h6,blockquote,pre';
	for (const cell of page.querySelectorAll('td,th')) {
		cell.querySelectorAll('img,table').forEach((el) => el.replaceWith(el.tagName === 'TABLE' ? (el.textContent ?? '') : ''));
		if (!cell.querySelector(BLOCKS)) continue;
		const lines: Node[][] = [[]];
		const walk = (node: Node) => {
			for (const child of [...node.childNodes]) {
				if (child instanceof Element && (child.matches(BLOCKS) || child.querySelector(BLOCKS))) {
					lines.push([]);
					walk(child);
					lines.push([]);
				} else lines[lines.length - 1].push(child);
			}
		};
		walk(cell);
		cell.replaceChildren(
			...lines
				.filter((line) => line.some((n) => n.textContent?.trim()))
				.map((line) => {
					const p = page.createElement('p');
					p.append(...line);
					return p;
				})
		);
	}
	return page.body.innerHTML;
}

/**
 * Tables as markdown has them: the first row is the header, a column shares one alignment, and a
 * cell holds lines of text. Whatever an edit leaves behind is brought back to that shape, so what
 * the writer sees is what will be saved.
 */
const MarkdownTable = Table.extend({
	addCommands() {
		return {
			...this.parent?.(),
			alignColumn:
				(align) =>
				({ state, tr, dispatch }) => {
					const { $from } = state.selection;
					for (let d = $from.depth; d > 0; d--) {
						const table = $from.node(d);
						if (table.type.name !== 'table') continue;
						const start = $from.start(d);
						const map = TableMap.get(table);
						const cell = $from.before(d + 2) - start;
						const { left } = map.findCell(cell);
						if (dispatch) {
							for (const pos of map.cellsInRect({ left, right: left + 1, top: 0, bottom: map.height })) {
								tr.setNodeMarkup(start + pos, undefined, { ...table.nodeAt(pos)!.attrs, align });
							}
						}
						return true;
					}
					return false;
				}
		};
	},
	addProseMirrorPlugins() {
		return [
			...(this.parent?.() ?? []),
			new Plugin({
				props: { transformPastedHTML: flattenCells },
				appendTransaction(transactions, _before, state) {
					if (!transactions.some((t) => t.docChanged)) return null;
					const { tableHeader, tableCell } = state.schema.nodes;
					const { tr } = state;
					state.doc.descendants((node: PMNode, pos: number) => {
						if (node.type.name !== 'table') return node.isBlock && !node.isTextblock;
						// A new row knows nothing of its columns yet, so the first cell that does speaks for all.
						const aligns: (string | null)[] = [];
						node.forEach((row) => {
							let x = 0;
							row.forEach((cell) => {
								aligns[x] ??= cell.attrs.align;
								x += cell.attrs.colspan;
							});
						});
						node.forEach((row, rowAt, y) => {
							let x = 0;
							row.forEach((cell, cellAt) => {
								const type = y === 0 ? tableHeader : tableCell;
								const align = aligns[x] ?? null;
								x += cell.attrs.colspan;
								if (cell.type !== type || cell.attrs.align !== align) tr.setNodeMarkup(pos + 1 + rowAt + 1 + cellAt, type, { ...cell.attrs, align });
							});
						});
						return false;
					});
					return tr.docChanged ? tr : null;
				}
			})
		];
	}
});

export const tables: Extensions = [
	MarkdownTable.configure({ resizable: false, View: null, renderWrapper: true, cellMinWidth: 64 }),
	TableRow,
	TableHeader.extend({ content: 'paragraph+' }),
	TableCell.extend({ content: 'paragraph+' })
];
