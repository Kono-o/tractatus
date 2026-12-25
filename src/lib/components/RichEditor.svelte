<script lang="ts" module>
	export interface Heading {
		text: string;
		level: number;
		pos: number;
	}
</script>

<script lang="ts">
	import 'katex/dist/katex.min.css';
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { Editor, getMarkRange } from '@tiptap/core';
	import { TextSelection } from '@tiptap/pm/state';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { uploadImage } from '$lib/api/images';
	import { anchored } from '$lib/anchored';
	import { become, pasteAddress } from '$lib/editor/cards';
	import { essayExtensions } from '$lib/editor/extensions';
	import { placeUpload, takeUpload } from '$lib/editor/figure';
	import { lookup, type Target } from '$lib/editor/lookup.svelte';
	import { looksLikeMarkdown } from '$lib/editor/paste';
	import { dismiss, type TriggerState } from '$lib/editor/slash';
	import { insertables, toolkit, type Asks } from '$lib/editor/tools';
	import { bookHref } from '$lib/links';
	import { markdownToEditorHtml } from '$lib/markdown/editor-html';
	import { docToMarkdown, type DocNode } from '$lib/markdown/serialize';
	import { swap } from '$lib/motion';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import BlockHandle from './editor/BlockHandle.svelte';
	import BlockMenu, { type Block } from './editor/BlockMenu.svelte';
	import ContextBar from './editor/ContextBar.svelte';
	import EditorDialog, { type Dialog } from './editor/EditorDialog.svelte';
	import LinkCard from './editor/LinkCard.svelte';
	import Toolbar from './editor/Toolbar.svelte';
	import ToolButton from './editor/ToolButton.svelte';

	let {
		content,
		version,
		onchange,
		onwords,
		onoutline,
		onfile,
		oncover,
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
		/** A picture in the text was chosen to stand for the essay. */
		oncover?: (src: string) => void;
		children?: Snippet;
	} = $props();

	let host = $state<HTMLElement>();
	let dock = $state<HTMLElement>();
	let editor = $state.raw<Editor>();
	/** Tiptap mutates in place; this makes the toolbar ask again. */
	let revision = $state(0);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let pending = false;
	/** What was loaded, and what this editor would write for it untouched. They can differ in spelling. */
	let source = '';
	let baseline = '';
	let last = '';

	let dialog = $state.raw<Dialog | null>(null);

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
		void diary.need(auth.userId);
		const clear = { top: 96, right: 0, bottom: 120, left: 0 };
		editor = new Editor({
			element: host!,
			extensions: essayExtensions({
				slash: {
					show(kind, state) {
						if (state) trigger = state;
						else if (trigger?.kind === kind) trigger = null;
					},
					key: (event) => blockMenu?.key(event) ?? false
				},
				onMathClick: (node, pos, display) => (dialog = { kind: 'math', latex: node.attrs.latex, display, pos })
			}),
			editorProps: {
				attributes: { class: 'prose', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Essay' },
				scrollMargin: clear,
				scrollThreshold: clear,
				handlePaste(_view, event) {
					const data = event.clipboardData;
					if (data?.files.length && !data.getData('text/plain')) return addPictures([...data.files]);
					const text = data?.getData('text/plain') ?? '';
					if (/^https?:\/\/\S+$/.test(text.trim())) return pasteAddress(editor!, text.trim());
					// Rich text brings its own structure, except from code editors, which only colour it.
					const html = data?.getData('text/html') ?? '';
					if ((html && !/vscode/i.test(html)) || editor!.isActive('codeBlock') || !looksLikeMarkdown(text)) return false;
					return editor!.commands.insertContent(markdownToEditorHtml(text));
				},
				handleDrop(view, event) {
					const files = [...(event.dataTransfer?.files ?? [])];
					// Something of the essay itself, on its way to another place in it.
					if (!files.length || view.dragging) return false;
					event.preventDefault();
					const text = files.find((f) => /\.(md|markdown|txt)$/i.test(f.name));
					if (text) onfile?.(text);
					else addPictures(files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos);
					return true;
				},
				handleKeyDown(_view, event) {
					if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
						event.preventDefault();
						asks.link();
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
				if (transaction.docChanged || transaction.selectionSet) keepInSight();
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
		const settle = () => {
			revision++;
			const hidden = viewport ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop) : 0;
			host?.closest<HTMLElement>('.editor')?.style.setProperty('--keyboard', `${hidden > 60 ? hidden : 0}px`);
		};
		const resized = () => (settle(), keepInSight());
		viewport?.addEventListener('resize', resized);
		viewport?.addEventListener('scroll', settle);
		return () => {
			viewport?.removeEventListener('resize', resized);
			viewport?.removeEventListener('scroll', settle);
			clearTimeout(timer);
			editor?.destroy();
			editor = undefined;
		};
	});

	/** On a phone the line being written must not slip behind the bar that sits on the keyboard. */
	let looking = 0;
	function keepInSight() {
		if (wide.current || looking) return;
		looking = requestAnimationFrame(() => {
			looking = 0;
			if (!editor?.isFocused || !dock) return;
			const { selection } = editor.state;
			const caret = selection instanceof TextSelection ? spot(selection.head, selection.head) : null;
			const floor = dock.getBoundingClientRect().top - 12;
			if (caret && caret.bottom > floor && caret.top < innerHeight * 1.5) scrollBy({ top: caret.bottom - floor });
		});
	}

	let loaded = untrack(() => version);
	$effect(() => {
		if (version === loaded) return;
		loaded = version;
		untrack(() => editor && load(content));
	});

	let focused = $state(false);
	/** The selection bar waits for the mouse to come up, or it would chase the selection. */
	let dragging = $state(false);
	/** A menu that typing opened, with "/", "@" or "[[". */
	let trigger = $state.raw<TriggerState | null>(null);
	/** The same menu, or one of things to do with a block, opened with a button. */
	let menu = $state.raw<{ rect: DOMRect; blocks: Block[]; label: string } | null>(null);
	let blockMenu = $state<BlockMenu>();
	let styling = $state(false);
	const wide = new MediaQuery('min-width: 900px', true);
	const mouse = new MediaQuery('(hover: hover) and (pointer: fine)', true);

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

	const asks: Asks = {
		link() {
			const editing = editor!.isActive('link');
			dialog = { kind: 'link', href: editing ? String(editor!.getAttributes('link').href ?? '') : '', text: '', editing, bare: editor!.state.selection.empty && !editing };
		},
		picture: () => (dialog = { kind: 'image', src: '', alt: '', pos: null }),
		formula: (display) => (dialog = { kind: 'math', latex: '', display, pos: null }),
		embed: (card) => (dialog = { kind: 'embed', address: '', card }),
		book: () =>
			(dialogs.pick = {
				title: 'Which book?',
				onpick: ({ bookId, title, bookAuthor, coverUrl }) =>
					void editor?.chain().focus().putBlock({ type: 'card', attrs: { href: bookHref(bookId), title, description: bookAuthor ?? '', image: coverUrl } }).run()
			})
	};
	const kit = toolkit(asks);
	const BLOCKS = insertables(() => editor, asks);

	const names = lookup(
		() => trigger,
		({ href, text, italic }: Target) =>
			editor!.chain().focus().insertContent([{ type: 'text', text, marks: [{ type: 'link', attrs: { href } }, ...(italic ? [{ type: 'italic' }] : [])] }, { type: 'text', text: ' ' }]).run()
	);

	function pickBlock(block: Block) {
		if (trigger) editor!.chain().focus().deleteRange(trigger.range).run();
		menu = null;
		block.run();
	}
	function closeBlocks() {
		menu = null;
		if (trigger && editor) dismiss(editor, trigger.kind);
		trigger = null;
	}
	const openInsert = (rect: DOMRect) => (menu = menu ? null : { rect, blocks: BLOCKS, label: 'Insert' });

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

	const typedAt = $derived.by(() => {
		void revision;
		return trigger && (spot(trigger.range.from, trigger.range.from) ?? trigger.rect);
	});
	const selected = $derived.by(() => {
		void revision;
		if (!editor || !focused || dragging || dialog || menu) return null;
		const { selection } = editor.state;
		if (!(selection instanceof TextSelection) || selection.empty || editor.isActive('codeBlock')) return null;
		// Phones have their own bar over a selection, and the toolbar is within reach.
		return mouse.current ? spot(selection.from, selection.to) : null;
	});
	const linked = $derived.by(() => {
		void revision;
		if (!editor || !focused || dialog || trigger || menu || !editor.state.selection.empty || !editor.isActive('link')) return null;
		const at = editor.state.selection.$from;
		const range = getMarkRange(at, editor.schema.marks.link);
		if (!range) return null;
		const href = String(editor.getAttributes('link').href ?? '');
		const alone = at.parent.type.name === 'paragraph' && range.from === at.start() && range.to === at.end() && /^(https?:|\/)/.test(href);
		return { href, rect: spot(range.from, range.to), block: alone ? at.before() : null };
	});

	function unlink() {
		editor!.chain().focus().extendMarkRange('link').unsetLink().run();
	}
</script>

<svelte:window
	onkeydowncapture={(e) => {
		if (menu && blockMenu?.key(e)) {
			e.preventDefault();
			e.stopPropagation();
		}
	}}
	onscroll={() => {
		if (trigger || selected || linked) revision++;
		else if (menu && wide.current) menu = null;
	}}
	onpointerdown={(e) => (dragging = e.pointerType === 'mouse' && Boolean(host?.contains(e.target as Node)))}
	onpointerup={() => (dragging = false)}
/>

<div class="editor">
	<div class="dock" bind:this={dock}>
		{#if editor && !styling}
			<ContextBar
				{editor}
				{revision}
				{oncover}
				onpicture={(pos, src, alt) => (dialog = { kind: 'image', pos, src, alt })}
				oncard={(pos, title, description) => (dialog = { kind: 'card', pos, title, description })}
			/>
		{/if}
		<Toolbar {editor} {revision} {kit} inserting={menu !== null} bind:styling oninsert={openInsert} />
	</div>
	<div class="page">
		{@render children?.()}
		<div class="host" bind:this={host}>
			{#if editor && wide.current && mouse.current}
				<BlockHandle
					{editor}
					{revision}
					oninsert={(rect) => void tick().then(() => (menu = { rect, blocks: BLOCKS, label: 'Insert' }))}
					onact={(rect, blocks) => (menu = { rect, blocks, label: 'Change' })}
				/>
			{/if}
		</div>
	</div>
</div>

{#if trigger}
	<BlockMenu
		bind:this={blockMenu}
		blocks={trigger.kind === 'blocks' ? BLOCKS : names.items}
		query={trigger.kind === 'blocks' ? trigger.query : ''}
		label={trigger.kind === 'people' ? 'Readers' : trigger.kind === 'pages' ? 'Books and essays' : 'Insert'}
		note={trigger.query ? '' : trigger.kind === 'pages' ? 'Type the title of a book or an essay' : trigger.kind === 'people' ? 'Type the name of a reader' : ''}
		rect={typedAt}
		onpick={pickBlock}
		onclose={closeBlocks}
	/>
{:else if menu}
	<BlockMenu bind:this={blockMenu} {...menu} onpick={pickBlock} onclose={closeBlocks} />
{:else if selected}
	<div class="quick" role="toolbar" aria-label="Format the selection" out:swap={{ duration: 110, y: 4 }} {@attach anchored(selected, 'above')}>
		{#each kit.quick as tool (tool.label)}<ToolButton {tool} {editor} {revision} round />{/each}
	</div>
{:else if linked}
	{const { href, rect, block } = $derived(linked)}
	<LinkCard {href} {rect} onedit={asks.link} onremove={unlink} oncard={block === null ? undefined : () => become(editor!, block, 'card')} />
{/if}

<!-- Keyed, because one may be asked for while the last is still on its way out. -->
{#if dialog && editor}{#key dialog}<EditorDialog {editor} {dialog} onclose={() => (dialog = null)} onfiles={(files) => addPictures(files)} />{/key}{/if}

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
	.page {
		max-width: 46rem;
		margin-inline: auto;
		padding: 1.5rem var(--pad) 8rem;
	}
	@media (min-width: 900px) {
		.dock {
			position: sticky;
			inset: var(--header-h) auto auto;
			z-index: 13;
			border: 0;
			background: none;
			backdrop-filter: none;
		}
		.page {
			padding-top: 3rem;
		}
	}
	.host {
		position: relative;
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
	/* What plays keeps the press to itself, so it only gets one once it has been chosen. */
	.host :global(.embed-host:not(.ProseMirror-selectednode) :is(iframe, audio, video)) {
		pointer-events: none;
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
