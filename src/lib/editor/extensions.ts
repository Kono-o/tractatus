import { InputRule, Node, mergeAttributes, type Extensions } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Heading from '@tiptap/extension-heading';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { BlockMath, InlineMath } from '@tiptap/extension-mathematics';
import type { Node as PMNode } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import { common, createLowlight } from 'lowlight';
import { BlockCommands, Callout, CalloutTitle, CardNode, EmbedNode, Gallery, Spoiler } from './blocks';
import { Figure } from './figure';
import { triggers, type TriggerHandlers } from './slash';
import { tables } from './table';
import { MoveBlocks, Typographer } from './typing';

declare module '@tiptap/core' {
	interface Commands<ReturnType> {
		footnote: { insertFootnote: () => ReturnType };
	}
}

/** `## Title {#id}` keeps its hand-written anchor. */
const AnchoredHeading = Heading.extend({
	addAttributes() {
		return {
			...this.parent?.(),
			id: {
				default: null,
				parseHTML: (el: HTMLElement) => el.getAttribute('id'),
				renderHTML: (attrs: Record<string, unknown>) => (attrs.id ? { id: attrs.id } : {})
			}
		};
	}
});

const DollarMath = InlineMath.extend({
	addInputRules() {
		return [
			...(this.parent?.() ?? []),
			new InputRule({
				find: /(?<![\w$\\])\$([^\s$](?:[^$\n]*[^\s$])?)\$$/,
				handler: ({ state, range, match }) => {
					state.tr.replaceWith(range.from, range.to, this.type.create({ latex: match[1] }));
				}
			})
		];
	}
});

const FootnoteRef = Node.create({
	name: 'footnoteRef',
	group: 'inline',
	inline: true,
	atom: true,
	addAttributes() {
		return { id: { default: '1', parseHTML: (el) => el.getAttribute('data-footnote-ref'), renderHTML: () => ({}) } };
	},
	parseHTML() {
		// Superscript also claims <sup>, so this has to be asked first.
		return [{ tag: 'sup[data-footnote-ref]', priority: 100 }];
	},
	renderHTML({ node }) {
		return ['sup', { 'data-footnote-ref': node.attrs.id, class: 'fn-ref' }, String(node.attrs.id)];
	},
	renderText({ node }) {
		return `[^${node.attrs.id}]`;
	}
});

const FootnoteDef = Node.create({
	name: 'footnoteDef',
	group: 'block',
	content: 'inline*',
	defining: true,
	addAttributes() {
		return { id: { default: '1', parseHTML: (el) => el.getAttribute('data-footnote-def'), renderHTML: () => ({}) } };
	},
	parseHTML() {
		return [{ tag: 'div[data-footnote-def]' }];
	},
	renderHTML({ node, HTMLAttributes }) {
		return ['div', mergeAttributes(HTMLAttributes, { 'data-footnote-def': node.attrs.id, class: 'fn-def' }), 0];
	},
	addCommands() {
		return {
			insertFootnote:
				() =>
				({ tr, dispatch, state }) => {
					let highest = 0;
					tr.doc.descendants((node) => {
						if (node.type.name === 'footnoteRef' || node.type.name === 'footnoteDef') {
							highest = Math.max(highest, Number.parseInt(node.attrs.id, 10) || 0);
						}
					});
					if (!dispatch) return true;
					const id = String(highest + 1);
					tr.insert(tr.selection.to, state.schema.nodes.footnoteRef.create({ id }));
					// TrailingNode keeps an empty paragraph last; the note belongs above it.
					let end = tr.doc.content.size;
					const last = tr.doc.lastChild;
					if (last?.type.name === 'paragraph' && last.content.size === 0) end -= last.nodeSize;
					tr.insert(end, this.type.create({ id }));
					tr.setSelection(TextSelection.create(tr.doc, end + 1)).scrollIntoView();
					return true;
				}
		};
	},
	addKeyboardShortcuts() {
		return {
			Enter: ({ editor }) =>
				editor.isActive('footnoteDef') &&
				editor
					.chain()
					.command(({ tr, state, dispatch }) => {
						const after = tr.selection.$from.after();
						if (dispatch) {
							tr.insert(after, state.schema.nodes.paragraph.create());
							tr.setSelection(TextSelection.create(tr.doc, after + 1));
						}
						return true;
					})
					.run()
		};
	}
});

export interface ExtensionOptions {
	placeholder?: string;
	slash?: TriggerHandlers;
	onMathClick?: (node: PMNode, pos: number, display: boolean) => void;
}

export function essayExtensions(options: ExtensionOptions = {}): Extensions {
	const katexOptions = { throwOnError: false };
	return [
		StarterKit.configure({
			heading: false,
			codeBlock: false,
			link: {
				openOnClick: false,
				autolink: true,
				defaultProtocol: 'https',
				HTMLAttributes: { rel: 'noopener noreferrer', target: null, class: null }
			}
		}),
		AnchoredHeading.configure({ levels: [1, 2, 3, 4, 5, 6] }),
		CodeBlockLowlight.configure({ lowlight: createLowlight(common), defaultLanguage: null }),
		Highlight,
		Subscript,
		Superscript,
		TaskList,
		TaskItem.configure({ nested: true }),
		Figure,
		...tables,
		Typographer,
		MoveBlocks,
		Callout,
		CalloutTitle,
		EmbedNode,
		CardNode,
		Gallery,
		Spoiler,
		BlockCommands,
		...(options.slash ? triggers(options.slash) : []),
		TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right'] }),
		Placeholder.configure({ placeholder: options.placeholder ?? 'Tell the reader something worth remembering, or press / for pictures, tables and more' }),
		DollarMath.configure({ katexOptions, onClick: (node, pos) => options.onMathClick?.(node, pos, false) }),
		BlockMath.configure({ katexOptions, onClick: (node, pos) => options.onMathClick?.(node, pos, true) }),
		FootnoteRef,
		FootnoteDef
	];
}
