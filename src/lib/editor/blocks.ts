import { Extension, InputRule, Mark, Node, markInputRule, mergeAttributes, type Editor } from '@tiptap/core';
import type { Node as PMNode, NodeType } from '@tiptap/pm/model';
import { NodeSelection, Plugin, TextSelection, type EditorState } from '@tiptap/pm/state';
import { cardHtml, embedHtml, embedOf, type Card as CardData } from '$lib/markdown/embeds';
import { calloutKind, type CalloutKind, type PictureSize } from '$lib/markdown/grammar';
import { players } from '$lib/markdown/players';

type Fold = 'open' | 'shut' | null;
declare module '@tiptap/core' {
	interface Commands<ReturnType> {
		callout: { setCallout: (kind: CalloutKind, fold?: Fold) => ReturnType; unsetCallout: () => ReturnType };
		blocks: {
			/** Puts a block where the cursor is: in place of an empty line, or after the block it is in. */
			putBlock: (node: { type: string; attrs?: Record<string, unknown> }) => ReturnType;
			duplicateBlock: () => ReturnType;
			deleteBlock: () => ReturnType;
		};
		gallery: { joinPictures: () => ReturnType; splitGallery: () => ReturnType; sizePicture: (size: PictureSize) => ReturnType };
	}
}

/** The place of the nearest node of a kind around the cursor. */
export function around(state: EditorState, name: string): { node: PMNode; pos: number; depth: number } | null {
	const { $from } = state.selection;
	for (let depth = $from.depth; depth > 0; depth--) if ($from.node(depth).type.name === name) return { node: $from.node(depth), pos: $from.before(depth), depth };
	return null;
}

// ── Callouts and folds ──────────────────────────────────────────────────────

export const CalloutTitle = Node.create({
	name: 'calloutTitle',
	content: 'text*',
	marks: 'bold italic code',
	defining: true,
	parseHTML: () => [{ tag: 'p[data-callout-title]', priority: 100 }],
	renderHTML: () => ['p', { class: 'callout-title', 'data-callout-title': '' }, 0]
});

export const Callout = Node.create({
	name: 'callout',
	group: 'block',
	content: 'calloutTitle block+',
	defining: true,
	addAttributes() {
		return {
			kind: { default: 'note', parseHTML: (el) => calloutKind(el.getAttribute('data-callout') ?? ''), renderHTML: ({ kind }) => ({ 'data-callout': kind, class: `callout callout--${kind}` }) },
			fold: { default: null, parseHTML: (el) => el.getAttribute('data-fold'), renderHTML: ({ fold }) => (fold ? { 'data-fold': fold } : {}) }
		};
	},
	parseHTML: () => [{ tag: 'div[data-callout]' }],
	renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes), 0],
	addCommands() {
		return {
			setCallout:
				(kind, fold = kind === 'toggle' ? 'shut' : null) =>
				({ state, tr, dispatch }) => {
					const inside = around(state, 'callout');
					if (inside) {
						if (dispatch) tr.setNodeMarkup(inside.pos, undefined, { kind, fold });
						return true;
					}
					const range = state.selection.$from.blockRange(state.selection.$to);
					if (!range) return false;
					const body: PMNode[] = [];
					for (let i = range.startIndex; i < range.endIndex; i++) body.push(range.parent.child(i));
					const { calloutTitle } = state.schema.nodes;
					if (!range.parent.canReplaceWith(range.startIndex, range.endIndex, this.type) || body.some((n) => !n.type.isInGroup('block'))) return false;
					const node = this.type.createChecked({ kind, fold }, [calloutTitle.create(), ...body]);
					if (dispatch) {
						const { from, to } = state.selection;
						tr.replaceWith(range.start, range.end, node);
						// A fold is nothing without its title; the others mostly do without one.
						tr.setSelection(kind === 'toggle' ? TextSelection.create(tr.doc, range.start + 2) : TextSelection.create(tr.doc, from + 3, to + 3)).scrollIntoView();
					}
					return true;
				},
			unsetCallout:
				() =>
				({ state, tr, dispatch }) => {
					const inside = around(state, 'callout');
					if (!inside) return false;
					if (dispatch) {
						const [title, ...body] = inside.node.children;
						const keep = title.content.size ? [state.schema.nodes.paragraph.create(null, title.content)] : [];
						const at = Math.max(inside.pos + 1, state.selection.from - (keep.length ? 1 : 3));
						tr.replaceWith(inside.pos, inside.pos + inside.node.nodeSize, [...keep, ...body]);
						tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(at, tr.doc.content.size))));
					}
					return true;
				}
		};
	},
	addKeyboardShortcuts() {
		return {
			Enter: ({ editor }) => {
				const { selection } = editor.state;
				if (selection.$from.parent.type.name !== 'calloutTitle') return false;
				const inside = around(editor.state, 'callout')!;
				return editor.chain().setTextSelection(inside.pos + 1 + inside.node.child(0).nodeSize + 1).scrollIntoView().run();
			},
			Backspace: ({ editor }) => {
				const { selection } = editor.state;
				if (!selection.empty || selection.$from.parentOffset) return false;
				if (selection.$from.parent.type.name === 'calloutTitle') return editor.commands.unsetCallout();
				// From the start of the text, back up into the title instead of tearing the box open.
				const inside = around(editor.state, 'callout');
				if (!inside || selection.$from.depth !== inside.depth + 1 || selection.$from.index(inside.depth) !== 1) return false;
				return editor.commands.setTextSelection(inside.pos + inside.node.child(0).nodeSize);
			}
		};
	},
	addInputRules() {
		return [
			new InputRule({
				find: /^\[!([a-z]+)\]([-+]?)\s$/i,
				handler: ({ range, match, chain }) => {
					const kind = calloutKind(match[1]);
					chain().deleteRange(range).command(({ state, commands }) => (around(state, 'blockquote') ? commands.lift('blockquote') : true))
						.setCallout(kind, match[2] === '+' ? 'open' : match[2] === '-' || kind === 'toggle' ? 'shut' : null)
						// As in the markdown: what follows on the same line is the title.
						.command(({ state, tr }) => (tr.setSelection(TextSelection.create(tr.doc, around(state, 'callout')!.pos + 2)), true)).run();
				}
			})
		];
	}
});

// ── Players and cards ───────────────────────────────────────────────────────

const theme = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

/** `pasted` addresses that are more than a link become what they lead to. */
export const EmbedNode = Node.create({
	name: 'embed',
	group: 'block',
	atom: true,
	draggable: true,
	addAttributes: () => ({ url: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-embed'), renderHTML: ({ url }: Record<string, unknown>) => ({ 'data-embed': url }) } }),
	parseHTML: () => [{ tag: 'div[data-embed]' }],
	renderHTML: ({ HTMLAttributes }) => ['div', HTMLAttributes],
	renderText: () => '',
	addNodeView() {
		return ({ node }) => {
			const dom = document.createElement('div');
			dom.className = 'embed-host';
			// Our own markup; the address in it is escaped.
			dom.innerHTML = embedHtml(node.attrs.url);
			// The first press chooses it, so that it can be moved or taken away; the next one plays.
			let chosen = false;
			let ready = false;
			dom.addEventListener('mousedown', () => (ready = chosen), true);
			dom.addEventListener(
				'click',
				(event) => {
					if (ready) return;
					event.preventDefault();
					event.stopImmediatePropagation();
				},
				true
			);
			const stop = players(dom, theme());
			const choose = (now: boolean) => {
				chosen = now;
				dom.classList.toggle('ProseMirror-selectednode', now);
			};
			return {
				dom,
				destroy: stop,
				ignoreMutation: () => true,
				selectNode: () => choose(true),
				deselectNode: () => choose(false),
				stopEvent: (event) => chosen && /^(mousedown|click|pointerdown|touchstart)$/.test(event.type)
			};
		};
	},
	addProseMirrorPlugins() {
		const { type } = this;
		return [
			new Plugin({
				// Watching what the text becomes, not which key was pressed: phone keyboards do not say.
				appendTransaction(transactions, before, state) {
					if (!transactions.some((t) => t.docChanged) || transactions.some((t) => t.getMeta('history$') || t.getMeta('addToHistory') === false)) return null;
					const { $from, empty } = state.selection;
					const { $from: $old } = before.selection;
					if (!empty || $from.depth < 1 || $from.parent.content.size || $from.parent.type.name !== 'paragraph') return null;
					const url = $old.parent.type.name === 'paragraph' ? $old.parent.textContent : '';
					const index = $from.index($from.depth - 1);
					const above = index > 0 ? $from.node($from.depth - 1).child(index - 1) : null;
					if (!url || $old.parentOffset !== $old.parent.content.size || above?.type.name !== 'paragraph' || above.textContent !== url || !embedOf(url)) return null;
					const at = $from.before() - above.nodeSize;
					return $from.node($from.depth - 1).canReplaceWith(index - 1, index, type) ? state.tr.replaceWith(at, at + above.nodeSize, type.create({ url })) : null;
				}
			})
		];
	}
});

export const CardNode = Node.create({
	name: 'card',
	group: 'block',
	atom: true,
	draggable: true,
	addAttributes() {
		const from = (name: string) => (el: HTMLElement) => el.getAttribute(name);
		return {
			href: { default: '', parseHTML: from('data-card'), renderHTML: ({ href }) => ({ 'data-card': href }) },
			title: { default: '', parseHTML: from('data-title'), renderHTML: ({ title }) => ({ 'data-title': title }) },
			description: { default: '', parseHTML: from('data-description'), renderHTML: ({ description }) => ({ 'data-description': description }) },
			image: { default: null, parseHTML: from('data-image'), renderHTML: ({ image }) => (image ? { 'data-image': image } : {}) },
			/** Still being looked up. Never saved. */
			waiting: { default: false, rendered: false }
		};
	},
	parseHTML: () => [{ tag: 'div[data-card]' }],
	renderHTML: ({ HTMLAttributes }) => ['div', HTMLAttributes],
	renderText: () => '',
	addNodeView() {
		return ({ node }) => {
			const dom = document.createElement('div');
			const show = (n: PMNode) => {
				dom.className = `card-host${n.attrs.waiting ? ' is-waiting' : ''}`;
				dom.innerHTML = cardHtml(n.attrs as CardData);
			};
			show(node);
			// Pressing it here selects it; the way out is on the bar above.
			dom.addEventListener('click', (event) => event.preventDefault());
			return { dom, ignoreMutation: () => true, update: (next) => next.type === node.type && (show(next), true) };
		};
	}
});

// ── Pictures beside each other ──────────────────────────────────────────────

const isPicture = (node: PMNode | null | undefined) => node?.type.name === 'image' || node?.type.name === 'gallery';

export const Gallery = Node.create({
	name: 'gallery',
	group: 'block',
	content: 'image+',
	parseHTML: () => [{ tag: 'div[data-gallery]' }],
	renderHTML: () => ['div', { 'data-gallery': '', class: 'gallery' }, 0],
	addCommands() {
		return {
			joinPictures:
				() =>
				({ state, tr, dispatch }) => {
					const { selection } = state;
					if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'image' || selection.$from.parent.type === this.type) return false;
					const { $from, $to } = selection;
					const [before, after] = [$from.nodeBefore, $to.nodeAfter];
					const other = isPicture(before) ? before! : isPicture(after) ? after! : null;
					if (!other) return false;
					const first = other === before;
					const theirs = other.type === this.type ? other.children : [other];
					const all = first ? [...theirs, selection.node] : [selection.node, ...theirs];
					if (all.length > 4) return false;
					const from = first ? $from.pos - other.nodeSize : $from.pos;
					if (dispatch) {
						tr.replaceWith(from, from + other.nodeSize + selection.node.nodeSize, this.type.create(null, all.map((n) => n.type.create({ ...n.attrs, size: null }))));
						tr.setSelection(NodeSelection.create(tr.doc, from + 1 + (first ? theirs.length : 0)));
					}
					return true;
				},
			splitGallery:
				() =>
				({ state, tr, dispatch }) => {
					const inside = around(state, 'gallery');
					if (!inside) return false;
					if (dispatch) {
						tr.replaceWith(inside.pos, inside.pos + inside.node.nodeSize, inside.node.content);
						tr.setSelection(NodeSelection.create(tr.doc, state.selection.from - 1));
					}
					return true;
				},
			sizePicture:
				(size) =>
				({ commands }) => commands.updateAttributes('image', { size })
		};
	},
	addProseMirrorPlugins() {
		const { type } = this;
		return [
			new Plugin({
				appendTransaction(transactions, _before, state) {
					if (!transactions.some((t) => t.docChanged)) return null;
					const { tr } = state;
					state.doc.descendants((node, pos) => {
						if (node.type !== type) return !node.isTextblock;
						// One picture is not a row of them.
						if (node.childCount === 1) tr.replaceWith(tr.mapping.map(pos), tr.mapping.map(pos + node.nodeSize), node.content);
						return false;
					});
					return tr.docChanged ? tr : null;
				}
			})
		];
	}
});

// ── Words to be uncovered ───────────────────────────────────────────────────

export const Spoiler = Mark.create({
	name: 'spoiler',
	parseHTML: () => [{ tag: 'span[data-spoiler]' }],
	renderHTML: () => ['span', { 'data-spoiler': '', class: 'spoiler-text' }, 0],
	addInputRules() {
		return [markInputRule({ find: /(?:^|\s)(\|\|(?![\s|])([^|]*[^\s|])\|\|)$/, type: this.type })];
	},
	addKeyboardShortcuts() {
		return { 'Mod-Shift-x': () => this.editor.commands.toggleMark(this.name) };
	}
});

// ── Whole blocks ────────────────────────────────────────────────────────────

/** The block a command is about: the list item the cursor is in, or else the outermost block. */
export function currentBlock(state: EditorState): { from: number; to: number } | null {
	const { selection } = state;
	const { $from, $to } = selection;
	if (selection instanceof NodeSelection) return { from: selection.from, to: selection.to };
	if (!$from.depth) return null;
	let depth = 1;
	for (let d = $from.depth; d > 0; d--) {
		if (/^(listItem|taskItem)$/.test($from.node(d).type.name)) {
			depth = d;
			break;
		}
	}
	const end = $to.depth >= depth && $to.start(depth - 1) === $from.start(depth - 1) ? $to.after(depth) : $from.after(depth);
	return { from: $from.before(depth), to: end };
}

export const BlockCommands = Extension.create({
	name: 'blockCommands',
	addCommands() {
		return {
			putBlock:
				({ type: name, attrs }) =>
				({ state, tr, dispatch }) => {
					const type: NodeType | undefined = state.schema.nodes[name];
					if (!type) return false;
					const { $from, $to } = state.selection;
					const line = $from.depth ? $from.parent : null;
					const holder = $from.depth ? $from.node($from.depth - 1) : null;
					const empty = line?.type.name === 'paragraph' && !line.content.size && holder?.canReplaceWith($from.index($from.depth - 1), $from.index($from.depth - 1) + 1, type);
					const at = empty ? $from.before() : $to.depth ? $to.after(1) : $to.pos;
					if (!dispatch) return true;
					const node = type.create(attrs);
					if (empty) tr.replaceWith(at, at + line!.nodeSize, node);
					else tr.insert(at, node);
					const after = at + node.nodeSize;
					if (!tr.doc.resolve(after).nodeAfter?.isTextblock) tr.insert(after, state.schema.nodes.paragraph.create());
					tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
					return true;
				},
			duplicateBlock:
				() =>
				({ state, tr, dispatch }) => {
					const block = currentBlock(state);
					if (!block) return false;
					if (dispatch) {
						const { selection } = state;
						const size = block.to - block.from;
						tr.insert(block.to, state.doc.slice(block.from, block.to).content);
						tr.setSelection(selection instanceof NodeSelection ? NodeSelection.create(tr.doc, block.to) : TextSelection.create(tr.doc, selection.anchor + size, selection.head + size)).scrollIntoView();
					}
					return true;
				},
			deleteBlock:
				() =>
				({ state, tr, dispatch }) => {
					const block = currentBlock(state);
					if (!block) return false;
					if (dispatch) {
						tr.deleteRange(block.from, block.to);
						tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(block.from, tr.doc.content.size)))).scrollIntoView();
					}
					return true;
				}
		};
	},
	addKeyboardShortcuts() {
		const { commands, chain } = this.editor;
		return {
			'Mod-d': () => commands.duplicateBlock(),
			'Mod-Alt-f': () => commands.insertFootnote(),
			'Mod-Alt-n': () => commands.setCallout('note'),
			'Mod-Alt-t': () => commands.setCallout('toggle'),
			'Mod-\\': () => chain().unsetAllMarks().run()
		};
	}
});

export const canEmbed = (editor: Editor, url: string) => Boolean(embedOf(url)) && !editor.isActive('codeBlock') && !editor.isActive('table');
