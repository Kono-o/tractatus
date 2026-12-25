<script lang="ts" module>
	export interface Heading {
		text: string;
		level: number;
		pos: number;
	}
</script>

<script lang="ts">
	import 'katex/dist/katex.min.css';
	import { onMount, untrack, type Snippet } from 'svelte';
	import AlignCenter from '@lucide/svelte/icons/align-center';
	import AlignLeft from '@lucide/svelte/icons/align-left';
	import AlignRight from '@lucide/svelte/icons/align-right';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Bold from '@lucide/svelte/icons/bold';
	import Code from '@lucide/svelte/icons/code';
	import Heading2 from '@lucide/svelte/icons/heading-2';
	import Heading3 from '@lucide/svelte/icons/heading-3';
	import Highlighter from '@lucide/svelte/icons/highlighter';
	import Image from '@lucide/svelte/icons/image';
	import Italic from '@lucide/svelte/icons/italic';
	import Link from '@lucide/svelte/icons/link';
	import List from '@lucide/svelte/icons/list';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import ListOrdered from '@lucide/svelte/icons/list-ordered';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import Quote from '@lucide/svelte/icons/quote';
	import Redo2 from '@lucide/svelte/icons/redo-2';
	import Sigma from '@lucide/svelte/icons/sigma';
	import SquareCode from '@lucide/svelte/icons/square-code';
	import Strikethrough from '@lucide/svelte/icons/strikethrough';
	import Subscript from '@lucide/svelte/icons/subscript';
	import Superscript from '@lucide/svelte/icons/superscript';
	import TableIcon from '@lucide/svelte/icons/table';
	import TextQuote from '@lucide/svelte/icons/text-quote';
	import Underline from '@lucide/svelte/icons/underline';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import Upload from '@lucide/svelte/icons/upload';
	import katex from 'katex';
	import { Editor, getMarkRange, type Range } from '@tiptap/core';
	import { exitSuggestion } from '@tiptap/suggestion';
	import { NodeSelection, TextSelection } from '@tiptap/pm/state';
	import { errorMessage } from '$lib/api/errors';
	import { uploadImage } from '$lib/api/images';
	import { anchored } from '$lib/anchored';
	import { essayExtensions } from '$lib/editor/extensions';
	import { placeUpload, takeUpload } from '$lib/editor/figure';
	import { slashKey, type SlashState } from '$lib/editor/slash';
	import { looksLikeMarkdown } from '$lib/editor/paste';
	import { markdownToEditorHtml } from '$lib/markdown/editor-html';
	import { safeHref, safeImage } from '$lib/markdown/grammar';
	import { TABLE_LANG } from '$lib/markdown/editor-html';
	import { docToMarkdown, type DocNode } from '$lib/markdown/serialize';
	import { bookHref } from '$lib/links';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { swap, unfold } from '$lib/motion';
	import BlockMenu, { type Block } from './editor/BlockMenu.svelte';
	import LinkCard from './editor/LinkCard.svelte';
	import Sheet from './Sheet.svelte';

	let {
		content,
		version,
		onchange,
		onwords,
		onoutline,
		onfile,
		children
	}: {
		/** Markdown. Read when the editor opens and whenever `version` changes; not on every keystroke. */
		content: string;
		version: number;
		onchange: (markdown: string) => void;
		/** `selected` is null unless some text is. */
		onwords: (all: number, selected: number | null) => void;
		onoutline?: (headings: Heading[]) => void;
		/** A text file was dropped on the page. */
		onfile?: (file: File) => void;
		children?: Snippet;
	} = $props();

	let host = $state<HTMLElement>();
	let editor: Editor | undefined;
	/** Tiptap mutates in place; this makes the toolbar ask again. */
	let revision = $state(0);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let pending = false;
	/** What was loaded, and what this editor would write for it untouched. They can differ in spelling. */
	let source = '';
	let baseline = '';
	let last = '';

	type Dialog =
		| { kind: 'link'; href: string; text: string; editing: boolean; bare: boolean }
		| { kind: 'image'; src: string; alt: string; pos: number | null }
		| { kind: 'math'; latex: string; display: boolean; pos: number | null; wasDisplay: boolean };
	let dialog = $state<Dialog | null>(null);
	let problem = $state('');

	const markdown = () => docToMarkdown(editor!.getJSON() as DocNode);
	const words = (text: string) => text.match(/\S+/g)?.length ?? 0;
	let total = 0;
	function survey() {
		total = words(editor!.getText({ blockSeparator: ' ' }));
		tellWords();
		if (!onoutline) return;
		const headings: Heading[] = [];
		editor!.state.doc.forEach((node, pos) => {
			if (node.type.name === 'heading' && node.textContent.trim()) headings.push({ text: node.textContent.trim(), level: node.attrs.level, pos });
		});
		onoutline(headings);
	}
	function tellWords() {
		const { doc, selection } = editor!.state;
		onwords(total, selection instanceof TextSelection && !selection.empty ? words(doc.textBetween(selection.from, selection.to, ' ')) : null);
	}

	/** Hands over anything typed in the last moment. */
	export function flush(): void {
		clearTimeout(timer);
		if (!pending || !editor) return;
		pending = false;
		survey();
		const now = markdown();
		if (now === last) return;
		last = now;
		onchange(now === baseline ? source : now);
	}
	export function focus(): void {
		editor?.commands.focus('start');
	}
	export function goTo(pos: number): void {
		editor?.chain().setTextSelection(pos + 1).focus(undefined, { scrollIntoView: false }).run();
		(editor?.view.nodeDOM(pos) as HTMLElement | null)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
	/** At the cursor, or after everything if there is none. */
	export function insertMarkdown(text: string): void {
		editor?.chain().focus().insertContent(markdownToEditorHtml(text)).run();
	}

	function load(text: string) {
		clearTimeout(timer);
		pending = false;
		source = text;
		editor!.chain().setMeta('addToHistory', false).setContent(markdownToEditorHtml(text), { emitUpdate: false }).run();
		baseline = last = markdown();
		survey();
		revision++;
	}

	onMount(() => {
		editor = new Editor({
			element: host!,
			extensions: essayExtensions({
				slash: {
					show: (state) => (slash = state),
					key: (event) => blockMenu?.key(event) ?? false
				},
				onMathClick: (node, pos, display) => {
					problem = '';
					dialog = { kind: 'math', latex: node.attrs.latex, display, pos, wasDisplay: display };
				}
			}),
			editorProps: {
				attributes: { class: 'prose', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Essay' },
				handlePaste(_view, event) {
					const data = event.clipboardData;
					if (data?.files.length && !data.getData('text/plain')) return addPictures([...data.files]);
					const text = data?.getData('text/plain') ?? '';
					// Rich text brings its own structure, except from code editors, which only colour it.
					const html = data?.getData('text/html') ?? '';
					if ((html && !/vscode/i.test(html)) || editor!.isActive('codeBlock') || !looksLikeMarkdown(text)) return false;
					return editor!.commands.insertContent(markdownToEditorHtml(text));
				},
				handleDrop(view, event) {
					const files = [...(event.dataTransfer?.files ?? [])];
					if (!files.length) return false;
					event.preventDefault();
					const text = files.find((f) => /\.(md|markdown|txt)$/i.test(f.name));
					if (text) onfile?.(text);
					else addPictures(files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos);
					return true;
				},
				handleKeyDown(_view, event) {
					if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
						event.preventDefault();
						openLink();
						return true;
					}
					return false;
				}
			},
			onUpdate() {
				pending = true;
				clearTimeout(timer);
				timer = setTimeout(flush, 250);
			},
			onTransaction({ transaction }) {
				revision++;
				if (transaction.selectionSet) tellWords();
			},
			onFocus: () => (focused = true),
			onBlur: () => {
				focused = false;
				flush();
			}
		});
		load(untrack(() => content));

		// Keep the phone toolbar on top of the keyboard where the page itself does not resize.
		const viewport = window.visualViewport;
		const dock = () => {
			revision++;
			const hidden = viewport ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop) : 0;
			host?.parentElement?.style.setProperty('--keyboard', `${hidden > 60 ? hidden : 0}px`);
		};
		viewport?.addEventListener('resize', dock);
		viewport?.addEventListener('scroll', dock);
		return () => {
			viewport?.removeEventListener('resize', dock);
			viewport?.removeEventListener('scroll', dock);
			clearTimeout(timer);
			editor?.destroy();
			editor = undefined;
		};
	});

	let loaded = untrack(() => version);
	$effect(() => {
		if (version === loaded) return;
		loaded = version;
		untrack(() => editor && load(content));
	});

	let focused = $state(false);
	/** The selection bar waits for the mouse to come up, or it would chase the selection. */
	let dragging = $state(false);
	let slash = $state.raw<SlashState | null>(null);
	/** The same menu, opened from the toolbar instead of by typing "/". */
	let inserting = $state.raw<DOMRect | null>(null);
	let blockMenu = $state<BlockMenu>();
	let filePicker = $state<HTMLInputElement>();

	const PICTURE = /^image\/(jpeg|png|webp|gif|avif|heic|heif|bmp|svg\+xml)$/;

	/** Uploads one after the other, so they land in the order they were chosen. */
	function addPictures(files: File[], pos = editor!.state.selection.from): boolean {
		const pictures = files.filter((f) => PICTURE.test(f.type));
		if (!pictures.length) return files.length > 0 && (toasts.error('Only pictures can be added this way.'), true);
		const view = editor!.view;
		const spotAt = view.state.doc.resolve(pos);
		// Between blocks, never inside a sentence. An empty line gives up its place.
		const spare = spotAt.depth === 1 && !spotAt.parent.content.size;
		const at = !spotAt.depth ? pos : spare ? spotAt.before(1) : spotAt.after(1);
		const queue = pictures.map((file) => ({ file, preview: URL.createObjectURL(file) }));
		for (const item of queue) placeUpload(view, item, item.preview, at);
		void (async () => {
			for (const item of queue) {
				let src: string | null = null;
				try {
					src = await uploadImage(item.file);
				} catch (e) {
					toasts.error(errorMessage(e));
				}
				URL.revokeObjectURL(item.preview);
				if (!editor) {
					if (src) toasts.error('A picture finished uploading after you left the page, so it is not in the essay.');
					return;
				}
				const where = takeUpload(view, item);
				if (src && where !== null) view.dispatch(view.state.tr.insert(where, view.state.schema.nodes.image.create({ src })));
			}
		})();
		return true;
	}

	function pickBlock(block: Block) {
		if (slash) editor!.chain().focus().deleteRange(slash.range).run();
		inserting = null;
		block.run();
	}
	function closeBlocks() {
		inserting = null;
		if (slash && editor) exitSuggestion(editor.view, slashKey);
		slash = null;
	}

	const run = (command: (e: Editor) => void) => () => editor && command(editor);
	const newPicture = () => ((problem = ''), (dialog = { kind: 'image', src: '', alt: '', pos: null }));
	const newFormula = (display: boolean) => ((problem = ''), (dialog = { kind: 'math', latex: '', display, pos: null, wasDisplay: false }));
	const mentionBook = () =>
		(dialogs.pick = {
			title: 'Mention a book',
			onpick: (book) =>
				editor?.chain().focus().insertContent([{ type: 'text', text: book.title, marks: [{ type: 'link', attrs: { href: bookHref(book.bookId) } }, { type: 'italic' }] }, { type: 'text', text: ' ' }]).run()
		});

	const BLOCKS: Block[] = [
		{ label: 'Heading', hint: 'Starts a section', also: 'title h2 ##', keys: '##', icon: Heading2, run: run((e) => e.chain().focus().toggleHeading({ level: 2 }).run()) },
		{ label: 'Subheading', hint: 'A part of a section', also: 'h3 ###', keys: '###', icon: Heading3, run: run((e) => e.chain().focus().toggleHeading({ level: 3 }).run()) },
		{ label: 'Picture', hint: 'Upload, or use an address', also: 'image photo upload', icon: Image, run: newPicture },
		{ label: 'Quote', hint: 'Somebody else’s words', also: 'blockquote citation >', keys: '>', icon: Quote, run: run((e) => e.chain().focus().toggleBlockquote().run()) },
		{ label: 'Bulleted list', hint: 'In no order', also: 'unordered points -', keys: '-', icon: List, run: run((e) => e.chain().focus().toggleBulletList().run()) },
		{ label: 'Numbered list', hint: 'In order', also: 'ordered steps 1.', keys: '1.', icon: ListOrdered, run: run((e) => e.chain().focus().toggleOrderedList().run()) },
		{ label: 'Checklist', hint: 'Things to tick off', also: 'todo task [ ]', keys: '[ ]', icon: ListChecks, run: run((e) => e.chain().focus().toggleTaskList().run()) },
		{ label: 'Table', hint: 'Rows and columns', also: 'grid', icon: TableIcon, run: run((e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()) },
		{ label: 'Book', hint: 'Link to its page here', also: 'mention cite reference', icon: BookOpen, run: mentionBook },
		{ label: 'Footnote', hint: 'An aside at the end', also: 'note reference citation', icon: TextQuote, run: run((e) => e.chain().focus().insertFootnote().run()) },
		{ label: 'Formula', hint: 'LaTeX on its own line', also: 'math equation latex $$', keys: '$$', icon: Sigma, run: () => newFormula(true) },
		{ label: 'Code block', hint: 'With colours for its language', also: 'program ```', keys: '```', icon: SquareCode, run: run((e) => e.chain().focus().toggleCodeBlock().run()) },
		{ label: 'Divider', hint: 'A pause between parts', also: 'line rule separator ---', keys: '---', icon: Minus, run: run((e) => e.chain().focus().setHorizontalRule().run()) }
	];

	const LANGUAGES = ['bash', 'c', 'cpp', 'csharp', 'css', 'diff', 'go', 'graphql', 'java', 'javascript', 'json', 'kotlin', 'lua', 'markdown', 'perl', 'php', 'python', 'r', 'ruby', 'rust', 'scss', 'sql', 'swift', 'typescript', 'xml', 'yaml'];

	const spot = (from: number, to: number): DOMRect | null => {
		try {
			const [a, b] = [editor!.view.coordsAtPos(from), editor!.view.coordsAtPos(to, -1)];
			const top = Math.min(a.top, b.top);
			const left = Math.abs(a.top - b.top) < 4 ? a.left : Math.min(a.left, b.left);
			return new DOMRect(left, top, Math.max(0, (Math.abs(a.top - b.top) < 4 ? b.right : Math.max(a.right, b.right)) - left), Math.max(a.bottom, b.bottom) - top);
		} catch {
			return null;
		}
	};

	/** What the cursor is in, for the controls that only make sense there. */
	const place = $derived.by(() => {
		void revision;
		if (!editor) return null;
		const { selection } = editor.state;
		if (selection instanceof NodeSelection && selection.node.type.name === 'image') return { kind: 'image' as const, pos: selection.from, attrs: selection.node.attrs };
		if (editor.isActive('table')) return { kind: 'table' as const };
		if (editor.isActive('codeBlock')) return { kind: 'code' as const, language: (editor.getAttributes('codeBlock').language as string | null) ?? '' };
		return null;
	});
	const selected = $derived.by(() => {
		void revision;
		if (!editor || !focused || dragging || dialog) return null;
		const { selection } = editor.state;
		if (!(selection instanceof TextSelection) || selection.empty || editor.isActive('codeBlock')) return null;
		// Phones have their own bar over a selection, and the toolbar is within reach.
		return matchMedia('(pointer: fine)').matches ? spot(selection.from, selection.to) : null;
	});
	const linked = $derived.by(() => {
		void revision;
		if (!editor || !focused || dialog || slash || !editor.state.selection.empty || !editor.isActive('link')) return null;
		const range: Range | undefined | void = getMarkRange(editor.state.selection.$from, editor.schema.marks.link);
		return range ? { href: String(editor.getAttributes('link').href ?? ''), rect: spot(range.from, range.to) } : null;
	});

	interface Tool {
		label: string;
		icon: typeof Bold;
		run: (e: Editor) => void;
		on?: (e: Editor) => boolean;
		off?: (e: Editor) => boolean;
	}

	const mark = (label: string, icon: typeof Bold, name: string): Tool => ({
		label,
		icon,
		run: (e) => e.chain().focus().toggleMark(name).run(),
		on: (e) => e.isActive(name)
	});
	const align = (label: string, icon: typeof Bold, side: 'left' | 'center' | 'right'): Tool => ({
		label,
		icon,
		run: (e) => (e.isActive('table') ? e.chain().focus().alignColumn(side) : e.chain().focus().setTextAlign(side)).run(),
		on: (e) => {
			if (e.isActive('table')) return (e.getAttributes(e.isActive('tableHeader') ? 'tableHeader' : 'tableCell').align ?? 'left') === side;
			return side === 'left' ? !e.isActive({ textAlign: 'center' }) && !e.isActive({ textAlign: 'right' }) : e.isActive({ textAlign: side });
		}
	});

	const TOOLS: Tool[][] = [
		[
			{ label: 'Undo (Ctrl+Z)', icon: Undo2, run: (e) => e.chain().focus().undo().run(), off: (e) => !e.can().undo() },
			{ label: 'Redo (Ctrl+Shift+Z)', icon: Redo2, run: (e) => e.chain().focus().redo().run(), off: (e) => !e.can().redo() }
		],
		[
			mark('Bold (Ctrl+B)', Bold, 'bold'),
			mark('Italic (Ctrl+I)', Italic, 'italic'),
			{ label: 'Link (Ctrl+K)', icon: Link, run: () => openLink(), on: (e) => e.isActive('link') }
		],
		[
			{ label: 'Heading', icon: Heading2, run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), on: (e) => e.isActive('heading', { level: 2 }) },
			{ label: 'Subheading', icon: Heading3, run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(), on: (e) => e.isActive('heading', { level: 3 }) },
			{ label: 'Quote', icon: Quote, run: (e) => e.chain().focus().toggleBlockquote().run(), on: (e) => e.isActive('blockquote') }
		],
		[
			{ label: 'Bulleted list', icon: List, run: (e) => e.chain().focus().toggleBulletList().run(), on: (e) => e.isActive('bulletList') },
			{ label: 'Numbered list', icon: ListOrdered, run: (e) => e.chain().focus().toggleOrderedList().run(), on: (e) => e.isActive('orderedList') },
			{ label: 'Checklist', icon: ListChecks, run: (e) => e.chain().focus().toggleTaskList().run(), on: (e) => e.isActive('taskList') }
		],
		[
			mark('Highlight', Highlighter, 'highlight'),
			mark('Underline (Ctrl+U)', Underline, 'underline'),
			mark('Strikethrough', Strikethrough, 'strike'),
			mark('Superscript', Superscript, 'superscript'),
			mark('Subscript', Subscript, 'subscript'),
			mark('Inline code', Code, 'code')
		],
		[
			{ label: 'Image', icon: Image, run: newPicture },
			{ label: 'Table', icon: TableIcon, run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), off: (e) => e.isActive('table') },
			{ label: 'Footnote', icon: TextQuote, run: (e) => e.chain().focus().insertFootnote().run(), off: (e) => e.isActive('codeBlock') || e.isActive('footnoteDef') },
			{ label: 'Formula', icon: Sigma, run: () => newFormula(false) },
			{ label: 'Code block', icon: SquareCode, run: (e) => e.chain().focus().toggleCodeBlock().run(), on: (e) => e.isActive('codeBlock') },
			{ label: 'Divider', icon: Minus, run: (e) => e.chain().focus().setHorizontalRule().run() }
		],
		[align('Align left', AlignLeft, 'left'), align('Centre', AlignCenter, 'center'), align('Align right', AlignRight, 'right')]
	];

	/** What a selection usually wants. */
	const QUICK = [TOOLS[1][0], TOOLS[1][1], TOOLS[1][2], TOOLS[4][0], TOOLS[4][2], TOOLS[4][5], TOOLS[2][0], TOOLS[2][1], TOOLS[2][2]];
	const TABLE_TOOLS: [string, (e: Editor) => void][] = [
		['Row above', (e) => e.chain().focus().addRowBefore().run()],
		['Row below', (e) => e.chain().focus().addRowAfter().run()],
		['Column left', (e) => e.chain().focus().addColumnBefore().run()],
		['Column right', (e) => e.chain().focus().addColumnAfter().run()],
		['Delete row', (e) => e.chain().focus().deleteRow().run()],
		['Delete column', (e) => e.chain().focus().deleteColumn().run()],
		['Delete table', (e) => e.chain().focus().deleteTable().run()]
	];

	/** `revision` is what the template tracks. */
	const ask = (_: number, question: ((e: Editor) => boolean) | undefined) => (editor && question ? question(editor) : false);

	function openLink() {
		const e = editor!;
		problem = '';
		const editing = e.isActive('link');
		dialog = { kind: 'link', href: editing ? String(e.getAttributes('link').href ?? '') : '', text: '', editing, bare: e.state.selection.empty && !editing };
	}

	function apply(event: SubmitEvent) {
		event.preventDefault();
		if (!dialog || !editor) return;
		const chain = editor.chain().focus();
		if (dialog.kind === 'link') {
			const typed = dialog.href.trim();
			const href = safeHref(/^[a-z][a-z\d+.-]*:|^[/#]/i.test(typed) ? typed : typed.includes('@') && !typed.includes('/') ? `mailto:${typed}` : `https://${typed}`);
			if (!typed || !href) return void (problem = 'That is not a web address.');
			if (dialog.bare) {
				chain.insertContent([{ type: 'text', text: dialog.text.trim() || typed, marks: [{ type: 'link', attrs: { href } }] }, { type: 'text', text: ' ' }]).run();
			} else chain.extendMarkRange('link').setLink({ href }).run();
		} else if (dialog.kind === 'image') {
			const src = safeImage(dialog.src.trim());
			if (!src) return void (problem = 'Use the full https:// address of the picture.');
			const alt = dialog.alt.trim() || null;
			if (dialog.pos === null) chain.setImage({ src, alt: alt ?? '' }).run();
			else chain.updateAttributes('image', { src, alt }).run();
		} else {
			const latex = dialog.latex.trim();
			if (!latex) return void (problem = 'Write a formula first.');
			const { pos, display, wasDisplay } = dialog;
			if (pos === null) (display ? chain.insertBlockMath({ latex }) : chain.insertInlineMath({ latex })).run();
			else if (display === wasDisplay) (display ? chain.updateBlockMath({ latex, pos }) : chain.updateInlineMath({ latex, pos })).run();
			else {
				chain
					.deleteRange({ from: pos, to: pos + 1 })
					.insertContentAt(pos, { type: display ? 'blockMath' : 'inlineMath', attrs: { latex } })
					.run();
			}
		}
		dialog = null;
	}

	function unlink() {
		editor!.chain().focus().extendMarkRange('link').unsetLink().run();
		dialog = null;
	}
	function removeMath() {
		if (dialog?.kind === 'math' && dialog.pos !== null) editor!.chain().focus().deleteRange({ from: dialog.pos, to: dialog.pos + 1 }).run();
		dialog = null;
	}

	const preview = $derived.by(() => {
		if (dialog?.kind !== 'math' || !dialog.latex.trim()) return { html: '', error: '' };
		try {
			return { html: katex.renderToString(dialog.latex, { displayMode: dialog.display, throwOnError: true }), error: '' };
		} catch (e) {
			return { html: '', error: e instanceof Error ? e.message.replace(/^KaTeX parse error: /, '') : 'That formula does not parse.' };
		}
	});
</script>

<svelte:window
	onkeydowncapture={(e) => {
		if (inserting && blockMenu?.key(e)) {
			e.preventDefault();
			e.stopPropagation();
		}
	}}
	onscroll={() => (slash || selected || linked) && revision++}
	onpointerdown={(e) => (dragging = e.pointerType === 'mouse' && Boolean(host?.contains(e.target as Node)))}
	onpointerup={() => (dragging = false)}
/>

{#snippet tool({ label, icon: Icon, run, on, off }: Tool)}
	<!-- Keep the selection (and the phone keyboard) while a tool is pressed. -->
	<button
		type="button"
		title={label}
		aria-label={label}
		aria-pressed={on ? ask(revision, on) : undefined}
		disabled={ask(revision, off)}
		onpointerdown={(e) => e.pointerType === 'mouse' && e.preventDefault()}
		onmousedown={(e) => e.preventDefault()}
		onclick={() => editor && run(editor)}><Icon size={17} strokeWidth={1.75} /></button
	>
{/snippet}

<div class="editor">
	<div class="dock">
	{#if place}
		<div class="context" role="toolbar" aria-label={place.kind === 'table' ? 'Table' : place.kind === 'code' ? 'Code block' : 'Picture'}>
			{#if place.kind === 'table'}
				{#each TABLE_TOOLS as [label, act] (label)}<button type="button" onmousedown={(e) => e.preventDefault()} onclick={() => act(editor!)}>{label}</button>{/each}
			{:else if place.kind === 'code'}
				{#if place.language === TABLE_LANG}<span>A table, as markdown</span>
				{:else}
					<label>Language
						<select value={LANGUAGES.includes(place.language) ? place.language : ''} onchange={(e) => editor!.chain().focus().updateAttributes('codeBlock', { language: e.currentTarget.value || null }).run()}>
							<option value="">{place.language && !LANGUAGES.includes(place.language) ? place.language : 'None'}</option>
							{#each LANGUAGES as language (language)}<option value={language}>{language}</option>{/each}
						</select>
					</label>
				{/if}
			{:else}
				{const picture = $derived(place)}
				<button type="button" onclick={() => ((problem = ''), (dialog = { kind: 'image', src: picture.attrs.src, alt: picture.attrs.alt ?? '', pos: picture.pos }))}>{picture.attrs.alt ? 'Description' : 'Describe it for people who cannot see it'}</button>
				<button type="button" onclick={() => editor!.chain().focus().deleteSelection().run()}>Remove</button>
			{/if}
		</div>
	{/if}
	<div class="tools" role="toolbar" aria-label="Formatting">
		<div role="group">
			<button
				type="button"
				class="insert"
				title="Insert"
				aria-label="Insert"
				aria-expanded={inserting !== null}
				onmousedown={(e) => e.preventDefault()}
				onclick={(e) => (inserting = inserting ? null : e.currentTarget.getBoundingClientRect())}><Plus size={18} strokeWidth={2} /></button
			>
		</div>
		{#each TOOLS as group, i (i)}
			<div role="group">
				{#each group as item (item.label)}{@render tool(item)}{/each}
			</div>
		{/each}
	</div>
	</div>
	<div class="page">
		{@render children?.()}
		<div class="host" bind:this={host}></div>
	</div>
</div>

{#if slash || inserting}
	<BlockMenu
		bind:this={blockMenu}
		blocks={BLOCKS}
		query={slash?.query ?? ''}
		rect={slash ? (void revision, spot(slash.range.from, slash.range.from) ?? slash.rect) : inserting}
		onpick={pickBlock}
		onclose={closeBlocks}
	/>
{:else if selected}
	<div class="quick" role="toolbar" aria-label="Format the selection" out:swap={{ duration: 110, y: 4 }} {@attach anchored(selected, 'above')}>{#each QUICK as item (item.label)}{@render tool(item)}{/each}</div>
{:else if linked}
	<LinkCard href={linked.href} rect={linked.rect} onedit={openLink} onremove={unlink} />
{/if}
<input
	bind:this={filePicker}
	type="file"
	accept="image/*"
	multiple
	hidden
	onchange={(e) => {
		const files = [...(e.currentTarget.files ?? [])];
		e.currentTarget.value = '';
		dialog = null;
		if (files.length) addPictures(files);
	}}
/>

{#if dialog}
	<Sheet title={dialog.kind === 'link' ? 'Link' : dialog.kind === 'image' ? 'Picture' : 'Formula'} onclose={() => (dialog = null)}>
		<form id="editor-dialog" onsubmit={apply} novalidate>
			{#if dialog.kind === 'link'}
				<label class="field"><span>Address</span><input class="input" type="url" inputmode="url" autocapitalize="none" autocomplete="off" placeholder="https://" data-autofocus bind:value={dialog.href} /></label>
				{#if dialog.bare}<label class="field"><span>Text</span><input class="input" bind:value={dialog.text} /></label>{/if}
			{:else if dialog.kind === 'image'}
				{#if dialog.pos === null}
					<button type="button" class="btn btn--primary btn--block" data-autofocus onclick={() => filePicker?.click()}><Upload size={15} />Choose from this device</button>
					<p class="or">You can also paste or drop pictures straight into the text. Or use one that is already on the web:</p>
				{/if}
				<label class="field"><span>Address of the picture</span><input class="input" type="url" inputmode="url" autocapitalize="none" autocomplete="off" placeholder="https://" bind:value={dialog.src} /></label>
				<label class="field"><span>Description, for people who cannot see it</span><input class="input" bind:value={dialog.alt} /></label>
			{:else}
				<label class="field"><span>LaTeX</span><textarea class="input latex" rows="3" spellcheck="false" autocapitalize="none" placeholder={'e^{i\\pi} + 1 = 0'} data-autofocus bind:value={dialog.latex}></textarea></label>
				<label class="check"><input type="checkbox" bind:checked={dialog.display} />On its own line</label>
				<div class="preview" aria-live="polite">
					<!-- KaTeX output; it escapes its input. -->
					{#if preview.html}{@html preview.html}{:else if preview.error}<small>{preview.error}</small>{/if}
				</div>
			{/if}
			{#if problem}<p class="alert" role="alert" transition:unfold>{problem}</p>{/if}
		</form>
		{#snippet footer()}
			{#if dialog?.kind === 'link' && dialog.editing}<button type="button" class="btn btn--danger first" onclick={unlink}>Remove link</button>{/if}
			{#if dialog?.kind === 'math' && dialog.pos !== null}<button type="button" class="btn btn--danger first" onclick={removeMath}>Remove</button>{/if}
			<button type="button" class="btn" onclick={() => (dialog = null)}>Cancel</button>
			<button type="submit" form="editor-dialog" class="btn btn--primary">{(dialog?.kind === 'link' && dialog.editing) || (dialog && 'pos' in dialog && dialog.pos !== null) ? 'Save' : 'Insert'}</button>
		{/snippet}
	</Sheet>
{/if}

<style>
	.dock {
		position: fixed;
		z-index: 11;
		inset: auto 0 var(--keyboard, 0px);
		padding-bottom: var(--safe-bottom);
		background: color-mix(in srgb, var(--bg) 88%, transparent);
		backdrop-filter: blur(20px) saturate(1.6);
		border-top: 1px solid var(--rule);
	}
	.tools,
	.context {
		display: flex;
		padding: 0.25rem 0.5rem;
		overflow-x: auto;
		overscroll-behavior: contain;
		scrollbar-width: none;
	}
	.context {
		align-items: center;
		gap: 0.25rem;
		border-bottom: 1px solid var(--rule);
		background: var(--card);
		font-size: 0.8125rem;
		color: var(--muted);
		animation: fade-in 0.2s;
	}
	.context button,
	.context label,
	.context span {
		flex: none;
		min-height: 2.25rem;
		padding-inline: 0.75rem;
		border-radius: 99px;
		transition: background-color 0.2s, color 0.2s;
	}
	@media (max-width: 899px) { .context button, .context label { min-height: 2.75rem; } }
	.context :is(label, span) {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.context button:hover {
		background: var(--surf);
		color: var(--ink);
	}
	.context select {
		padding: 0.25rem;
		border: 1px solid var(--rule);
		border-radius: 0.5rem;
		background: var(--card);
		font: 0.75rem var(--mono) !important;
	}
	.quick {
		position: fixed;
		z-index: 13;
		visibility: hidden;
		display: flex;
		padding: 0.25rem;
		border: 1px solid var(--rule);
		border-radius: 99px;
		animation: rise-in 0.2s var(--ease);
		background: var(--card);
		box-shadow: var(--shadow);
	}
	.or {
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.tools .insert {
		background: var(--lilac-tint);
		color: var(--lilac);
	}
	.tools div {
		display: flex;
		flex: none;
	}
	.tools div + div {
		margin-left: 0.375rem;
		padding-left: 0.375rem;
		border-left: 1px solid var(--rule);
	}
	:is(.tools, .quick) button {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 0.75rem;
		color: var(--hint);
		transition: color 0.15s, background-color 0.15s, scale 0.2s var(--ease);
	}
	:is(.tools, .quick) button:hover:not(:disabled) {
		color: var(--ink);
	}
	.quick button {
		border-radius: 50%;
	}
	:is(.tools, .quick) button:active:not(:disabled) {
		scale: 0.88;
	}
	:is(.tools, .quick) button[aria-pressed='true'] {
		background: var(--surf);
		color: var(--ink);
	}
	:is(.tools, .quick) button:disabled {
		opacity: 0.35;
	}
	.page {
		max-width: 46rem;
		margin-inline: auto;
		padding: 1.5rem var(--pad) 8rem;
	}
	@media (min-width: 900px) {
		.dock {
			position: sticky;
			inset: var(--header-h) auto auto;
			border-block: 1px solid var(--rule);
		}
		.tools,
		.context {
			justify-content: safe center;
			padding: 0.25rem 1rem;
		}
		/* Over the page, not in it: the text must not move under a click. */
		.context {
			position: absolute;
			inset: 100% 0 auto;
			margin-top: 1px;
		}
		.context button {
			min-height: 1.75rem;
		}
		:is(.tools, .quick) button {
			width: 2.125rem;
			height: 2.125rem;
		}
		.page {
			padding-top: 3rem;
		}
	}
	form {
		display: grid;
		gap: 1rem;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		font-size: 0.875rem;
	}
	.latex {
		font-family: var(--mono);
	}
	.preview {
		min-height: 3.5rem;
		padding: 0.75rem;
		overflow-x: auto;
		border-radius: var(--radius);
		background: var(--surf);
		text-align: center;
	}
	.preview small {
		color: var(--hint);
	}
	.first {
		margin-right: auto;
	}

	.host :global(.ProseMirror) {
		min-height: 45vh;
		outline: none;
		white-space: pre-wrap;
	}
	.host :global(p.is-editor-empty:first-child::before) {
		content: attr(data-placeholder);
		float: left;
		height: 0;
		color: var(--hint);
		pointer-events: none;
	}
	.host :global(.ProseMirror-selectednode) {
		outline: 1.5px solid var(--hint);
		outline-offset: 3px;
		border-radius: 4px;
	}
	.host :global(.suggestion) {
		color: var(--hint);
	}
	.host :global(figure) {
		position: relative;
	}
	.host :global(figure input) {
		display: block;
		width: 100%;
		margin-top: 0.5rem;
		font: 0.8125rem/1.5 var(--ui);
		text-align: center;
		color: var(--hint);
		outline: none;
	}
	.host :global(figure:not(.captioned, :hover, .ProseMirror-selectednode) input:not(:focus)) {
		opacity: 0;
	}
	.host :global(.broken img) {
		min-height: 6rem;
		width: 100%;
		border: 1px dashed var(--feed-rule);
	}
	.host :global(.uploading img) {
		max-height: 24rem;
		opacity: 0.4;
	}
	.host :global(.uploading span) {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font: 500 0.8125rem var(--ui);
	}
	.host :global(.tableWrapper) {
		overflow-x: auto;
	}
	.host :global(:is(th, td)) {
		position: relative;
		min-width: 5rem;
	}
	.host :global(:is(th, td) p) {
		font: inherit;
		margin: 0;
	}
	.host :global(.selectedCell::after) {
		content: '';
		position: absolute;
		inset: 0;
		background: color-mix(in srgb, var(--accent) 18%, transparent);
		pointer-events: none;
	}
	@media (hover: none) {
		.host :global(figure input) {
			opacity: 1 !important;
		}
	}
	.host :global([data-type='inline-math']),
	.host :global([data-type='block-math']) {
		cursor: pointer;
	}
	.host :global(ul[data-type='taskList']) {
		padding-left: 0;
	}
	.host :global(ul[data-type='taskList'] li) {
		display: flex;
		gap: 0.6em;
	}
	.host :global(ul[data-type='taskList'] li > div) {
		flex: 1;
	}
	.host :global(ul[data-type='taskList'] input) {
		accent-color: var(--accent);
	}
	.host :global(.fn-ref) {
		padding: 0 0.15em;
		color: var(--accent);
	}
	.host :global(.fn-def) {
		position: relative;
		padding-left: 1.75em;
		font-size: 0.875em;
		color: var(--muted);
	}
	.host :global(.fn-def::before) {
		content: attr(data-footnote-def) '.';
		position: absolute;
		left: 0;
		color: var(--hint);
	}
</style>
