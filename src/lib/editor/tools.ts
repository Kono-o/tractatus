import AlignCenter from '@lucide/svelte/icons/align-center';
import AlignLeft from '@lucide/svelte/icons/align-left';
import AlignRight from '@lucide/svelte/icons/align-right';
import ArrowDown from '@lucide/svelte/icons/arrow-down';
import ArrowUp from '@lucide/svelte/icons/arrow-up';
import AtSign from '@lucide/svelte/icons/at-sign';
import Bold from '@lucide/svelte/icons/bold';
import BookMarked from '@lucide/svelte/icons/book-marked';
import BookOpen from '@lucide/svelte/icons/book-open';
import Code from '@lucide/svelte/icons/code';
import Copy from '@lucide/svelte/icons/copy';
import EyeOff from '@lucide/svelte/icons/eye-off';
import Heading2 from '@lucide/svelte/icons/heading-2';
import Heading3 from '@lucide/svelte/icons/heading-3';
import Highlighter from '@lucide/svelte/icons/highlighter';
import Image from '@lucide/svelte/icons/image';
import IndentDecrease from '@lucide/svelte/icons/indent-decrease';
import IndentIncrease from '@lucide/svelte/icons/indent-increase';
import Italic from '@lucide/svelte/icons/italic';
import Lightbulb from '@lucide/svelte/icons/lightbulb';
import Library from '@lucide/svelte/icons/library';
import Link from '@lucide/svelte/icons/link';
import List from '@lucide/svelte/icons/list';
import ListChecks from '@lucide/svelte/icons/list-checks';
import ListCollapse from '@lucide/svelte/icons/list-collapse';
import ListOrdered from '@lucide/svelte/icons/list-ordered';
import Minus from '@lucide/svelte/icons/minus';
import Music from '@lucide/svelte/icons/music';
import Newspaper from '@lucide/svelte/icons/newspaper';
import Quote from '@lucide/svelte/icons/quote';
import Redo2 from '@lucide/svelte/icons/redo-2';
import RemoveFormatting from '@lucide/svelte/icons/remove-formatting';
import Sigma from '@lucide/svelte/icons/sigma';
import SquareCode from '@lucide/svelte/icons/square-code';
import Strikethrough from '@lucide/svelte/icons/strikethrough';
import Subscript from '@lucide/svelte/icons/subscript';
import Superscript from '@lucide/svelte/icons/superscript';
import TableIcon from '@lucide/svelte/icons/table';
import TextQuote from '@lucide/svelte/icons/text-quote';
import Trash2 from '@lucide/svelte/icons/trash-2';
import Type from '@lucide/svelte/icons/type';
import Underline from '@lucide/svelte/icons/underline';
import Undo2 from '@lucide/svelte/icons/undo-2';
import type { Editor } from '@tiptap/core';
import type { Block } from '$lib/components/editor/BlockMenu.svelte';
import { MOD } from './keys';
import { moveBlock } from './typing';

export interface Tool {
	label: string;
	icon: typeof Bold;
	run: (e: Editor) => void;
	on?: (e: Editor) => boolean;
	off?: (e: Editor) => boolean;
}
/** What needs more asked before it can be done. */
export interface Asks {
	link(): void;
	picture(): void;
	formula(display: boolean): void;
	/** A player or a card, whichever is wanted first. */
	embed(card: boolean): void;
	/** A book, an essay, a review or anything else here, or a passage of it. */
	reference(): void;
}

const mark = (label: string, icon: typeof Bold, name: string): Tool => ({ label, icon, run: (e) => e.chain().focus().toggleMark(name).run(), on: (e) => e.isActive(name) });
const align = (label: string, icon: typeof Bold, side: 'left' | 'center' | 'right'): Tool => ({
	label,
	icon,
	run: (e) => (e.isActive('table') ? e.chain().focus().alignColumn(side) : e.chain().focus().setTextAlign(side)).run(),
	on: (e) => {
		if (e.isActive('table')) return (e.getAttributes(e.isActive('tableHeader') ? 'tableHeader' : 'tableCell').align ?? 'left') === side;
		return side === 'left' ? !e.isActive({ textAlign: 'center' }) && !e.isActive({ textAlign: 'right' }) : e.isActive({ textAlign: side });
	}
});
const item = (e: Editor) => (e.isActive('taskItem') ? 'taskItem' : 'listItem');

const move = (direction: -1 | 1) => (e: Editor) => e.chain().focus().command(moveBlock(direction)).run();
const table = (e: Editor) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();

export const undo: Tool = { label: `Undo (${MOD}+Z)`, icon: Undo2, run: (e) => e.chain().focus().undo().run(), off: (e) => !e.can().undo() };
export const redo: Tool = { label: `Redo (${MOD}+Shift+Z)`, icon: Redo2, run: (e) => e.chain().focus().redo().run(), off: (e) => !e.can().redo() };
export const bold = mark(`Bold (${MOD}+B)`, Bold, 'bold');
export const italic = mark(`Italic (${MOD}+I)`, Italic, 'italic');
const strike = mark('Strikethrough', Strikethrough, 'strike');
const highlight = mark('Highlight', Highlighter, 'highlight');
const code = mark(`Inline code (${MOD}+E)`, Code, 'code');
export const MARKS = [
	mark(`Underline (${MOD}+U)`, Underline, 'underline'), strike, highlight, code, mark('Spoiler', EyeOff, 'spoiler'),
	mark('Superscript', Superscript, 'superscript'), mark('Subscript', Subscript, 'subscript')
];
export const text: Tool = {
	label: 'Text',
	icon: Type,
	run: (e) => (e.isActive('blockquote') ? e.chain().focus().lift('blockquote') : e.chain().focus()).setParagraph().run(),
	on: (e) => e.isActive('paragraph') && !e.isActive('blockquote')
};
export const heading: Tool = { label: 'Heading', icon: Heading2, run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), on: (e) => e.isActive('heading', { level: 2 }) };
export const subheading: Tool = { label: 'Subheading', icon: Heading3, run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(), on: (e) => e.isActive('heading', { level: 3 }) };
export const quote: Tool = { label: 'Quote', icon: Quote, run: (e) => e.chain().focus().toggleBlockquote().run(), on: (e) => e.isActive('blockquote') };
export const LISTS: Tool[] = [
	{ label: 'Bulleted list', icon: List, run: (e) => e.chain().focus().toggleBulletList().run(), on: (e) => e.isActive('bulletList') },
	{ label: 'Numbered list', icon: ListOrdered, run: (e) => e.chain().focus().toggleOrderedList().run(), on: (e) => e.isActive('orderedList') },
	{ label: 'Checklist', icon: ListChecks, run: (e) => e.chain().focus().toggleTaskList().run(), on: (e) => e.isActive('taskList') }
];
export const ALIGN = [align('Align left', AlignLeft, 'left'), align('Centre', AlignCenter, 'center'), align('Align right', AlignRight, 'right')];
export const clear: Tool = { label: 'Clear formatting', icon: RemoveFormatting, run: (e) => e.chain().focus().unsetAllMarks().run(), off: (e) => e.state.selection.empty };
/** The whole paragraph, or the item in a list. */
export const BLOCK: Tool[] = [
	{ label: 'Move up', icon: ArrowUp, run: move(-1), off: (e) => !e.can().command(moveBlock(-1)) },
	{ label: 'Move down', icon: ArrowDown, run: move(1), off: (e) => !e.can().command(moveBlock(1)) },
	{ label: 'Move out', icon: IndentDecrease, run: (e) => e.chain().focus().liftListItem(item(e)).run(), off: (e) => !e.can().liftListItem(item(e)) },
	{ label: 'Move in', icon: IndentIncrease, run: (e) => e.chain().focus().sinkListItem(item(e)).run(), off: (e) => !e.can().sinkListItem(item(e)) },
	{ label: 'Duplicate', icon: Copy, run: (e) => e.chain().focus().duplicateBlock().run() },
	{ label: 'Delete', icon: Trash2, run: (e) => e.chain().focus().deleteBlock().run() }
];

/** The tools that ask something first, and what is put together from them. */
export function toolkit(asks: Asks) {
	const link: Tool = { label: `Link (${MOD}+K)`, icon: Link, run: () => asks.link(), on: (e) => e.isActive('link') };
	const picture: Tool = { label: 'Picture', icon: Image, run: () => asks.picture() };
	return {
		link,
		picture,
		/** Along the top of a wide screen. */
		groups: [
			[undo, redo],
			[bold, italic, link],
			[heading, subheading, quote],
			LISTS,
			MARKS,
			[
				picture,
				{ label: 'Book, essay, review or reader', icon: Library, run: () => asks.reference() },
				{ label: 'Music, video or a card', icon: Music, run: () => asks.embed(false) },
				{ label: 'Table', icon: TableIcon, run: table, off: (e) => e.isActive('table') },
				{ label: `Footnote (${MOD}+Alt+F)`, icon: TextQuote, run: (e) => e.chain().focus().insertFootnote().run(), off: (e) => e.isActive('codeBlock') || e.isActive('footnoteDef') },
				{ label: 'Formula', icon: Sigma, run: () => asks.formula(false) }
			],
			ALIGN
		] satisfies Tool[][] as Tool[][],
		/** What a selection usually wants. */
		quick: [bold, italic, link, highlight, strike, code, heading, subheading, quote]
	};
}

/** Types what opens the menu of readers or of pages. */
const type = (characters: string) => (e: Editor) => {
	const { $from } = e.state.selection;
	const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
	e.chain().focus().insertContent(`${before && !/\s$/.test(before) ? ' ' : ''}${characters}`).run();
};

/** Everything `/` offers. */
export function insertables(editor: () => Editor | undefined, asks: Asks): Block[] {
	const run = (command: (e: Editor) => void) => () => editor() && command(editor()!);
	return [
		{ label: 'Heading', hint: 'Starts a section', also: 'title h2 ##', keys: '##', icon: Heading2, run: run(heading.run) },
		{ label: 'Subheading', hint: 'A part of a section', also: 'h3 ###', keys: '###', icon: Heading3, run: run(subheading.run) },
		{ label: 'Picture', hint: 'Upload, or use an address', also: 'image photo upload', icon: Image, run: asks.picture },
		{ label: 'Music or video', hint: 'Spotify, YouTube and others', also: 'embed song podcast audio film player tweet post x instagram tiktok soundcloud vimeo figma codepen', icon: Music, run: () => asks.embed(false) },
		{ label: 'Link card', hint: 'A page with its picture', also: 'embed preview bookmark url website', icon: Newspaper, run: () => asks.embed(true) },
		{ label: 'Book', hint: 'With its cover and author', also: 'cite reference card', icon: BookMarked, run: asks.reference },
		{ label: 'Reference', hint: 'An essay, review, list or reader', also: 'cite essay review list comment passage quote card share', icon: Library, run: asks.reference },
		{ label: 'Quote', hint: 'Somebody else’s words', also: 'blockquote citation >', keys: '>', icon: Quote, run: run(quote.run) },
		{ label: 'Callout', hint: 'A note, a tip or a warning', also: 'note tip warning box aside info important caution admonition', icon: Lightbulb, run: run((e) => e.chain().focus().setCallout('note').run()) },
		{ label: 'Folded section', hint: 'Opens when pressed', also: 'toggle details collapse accordion spoiler', icon: ListCollapse, run: run((e) => e.chain().focus().setCallout('toggle').run()) },
		{ label: 'Bulleted list', hint: 'In no order', also: 'unordered points -', keys: '-', icon: List, run: run(LISTS[0].run) },
		{ label: 'Numbered list', hint: 'In order', also: 'ordered steps 1.', keys: '1.', icon: ListOrdered, run: run(LISTS[1].run) },
		{ label: 'Checklist', hint: 'Things to tick off', also: 'todo task [ ]', keys: '[ ]', icon: ListChecks, run: run(LISTS[2].run) },
		{ label: 'Table', hint: 'Rows and columns', also: 'grid', icon: TableIcon, run: run(table) },
		{ label: 'Title', hint: 'A book or an essay, in the sentence', also: 'link page [[', keys: '[[', icon: BookOpen, run: run(type('[[')) },
		{ label: 'Mention', hint: 'A reader, who hears about it', also: 'person people user reader tag ping @', keys: '@', icon: AtSign, run: run(type('@')) },
		{ label: 'Footnote', hint: 'An aside at the end', also: 'note reference citation', icon: TextQuote, run: run((e) => e.chain().focus().insertFootnote().run()) },
		{ label: 'Formula', hint: 'LaTeX on its own line', also: 'math equation latex $$', keys: '$$', icon: Sigma, run: () => asks.formula(true) },
		{ label: 'Code block', hint: 'With colours for its language', also: 'program ```', keys: '```', icon: SquareCode, run: run((e) => e.chain().focus().toggleCodeBlock().run()) },
		{ label: 'Divider', hint: 'A pause between parts', also: 'line rule separator ---', keys: '---', icon: Minus, run: run((e) => e.chain().focus().setHorizontalRule().run()) }
	];
}
