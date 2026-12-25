<script lang="ts">
	import Bold from '@lucide/svelte/icons/bold';
	import Heading2 from '@lucide/svelte/icons/heading-2';
	import Image from '@lucide/svelte/icons/image';
	import Italic from '@lucide/svelte/icons/italic';
	import Link from '@lucide/svelte/icons/link';
	import List from '@lucide/svelte/icons/list';
	import Quote from '@lucide/svelte/icons/quote';
	import { errorMessage } from '$lib/api/errors';
	import { uploadImage } from '$lib/api/images';
	import { enter, indent, link, prefix, wrap, type RawEdit } from '$lib/editor/raw';
	import { toasts } from '$lib/stores/toasts.svelte';

	/** The markdown itself, with the help a plain text box does not give. */
	let { value, onchange }: { value: string; onchange: (markdown: string) => void } = $props();

	let box = $state<HTMLTextAreaElement>();
	let filePicker = $state<HTMLInputElement>();

	type Change = (text: string, from: number, to: number) => RawEdit | null;
	/** Typed in as if by hand, so that the browser's own Undo takes it back. */
	function apply(change: Change): boolean {
		const edit = box && change(box.value, box.selectionStart, box.selectionEnd);
		if (!edit) return false;
		box!.focus({ preventScroll: true });
		box!.setSelectionRange(edit.from, edit.to);
		const done = edit.text ? document.execCommand('insertText', false, edit.text) : edit.from === edit.to || document.execCommand('delete');
		if (!done) {
			box!.setRangeText(edit.text);
			onchange(box!.value);
		}
		box!.setSelectionRange(...edit.select);
		return true;
	}

	const bold: Change = (t, a, b) => wrap(t, a, b, '**');
	const italic: Change = (t, a, b) => wrap(t, a, b, '*');
	const TOOLS: [string, typeof Bold, () => void][] = [
		['Bold', Bold, () => apply(bold)],
		['Italic', Italic, () => apply(italic)],
		['Link', Link, () => apply(link)],
		['Heading', Heading2, () => apply((t, a, b) => prefix(t, a, b, '## '))],
		['Bulleted list', List, () => apply((t, a, b) => prefix(t, a, b, '- '))],
		['Quote', Quote, () => apply((t, a, b) => prefix(t, a, b, '> '))],
		['Picture', Image, () => filePicker?.click()]
	];
	const KEYS: Record<string, Change> = { b: bold, i: italic, k: link, e: (t, a, b) => wrap(t, a, b, '`') };

	function onkeydown(event: KeyboardEvent) {
		if (event.isComposing || event.altKey) return;
		const key = event.key.toLowerCase();
		let used = false;
		if ((event.ctrlKey || event.metaKey) && !event.shiftKey && KEYS[key]) used = apply(KEYS[key]) || true;
		else if (event.ctrlKey || event.metaKey) return;
		else if (key === 'enter' && !event.shiftKey && box!.selectionStart === box!.selectionEnd) used = apply(enter);
		else if (key === 'tab') used = apply((t, a, b) => indent(t, a, b, event.shiftKey));
		if (used) event.preventDefault();
	}

	async function addPictures(files: File[]) {
		for (const file of files) {
			const mark = `![Uploading ${file.name.replace(/[[\]()\\]/g, '')}…]()`;
			apply((t, a, b) => ({ from: a, to: b, text: `${a && !/\n\n$/.test(t.slice(0, a)) ? '\n\n' : ''}${mark}\n\n`, select: [a, a] }));
			box!.setSelectionRange(box!.value.indexOf(mark) + mark.length + 2, box!.value.indexOf(mark) + mark.length + 2);
			const settle = (text: string) => {
				const at = box?.value.indexOf(mark) ?? -1;
				if (at < 0) return;
				const { selectionStart, selectionEnd } = box!;
				box!.setRangeText(text, at, at + mark.length, 'preserve');
				if (selectionStart < at) box!.setSelectionRange(selectionStart, selectionEnd);
				onchange(box!.value);
			};
			try {
				settle(`![](${await uploadImage(file)})`);
			} catch (e) {
				settle('');
				toasts.error(errorMessage(e));
			}
		}
	}
	function take(event: ClipboardEvent | DragEvent, data: DataTransfer | null) {
		const files = [...(data?.files ?? [])].filter((f) => f.type.startsWith('image/'));
		const text = data?.getData('text/plain').trim() ?? '';
		if (files.length) void addPictures(files);
		// An address over chosen words makes a link of them.
		else if (event.type === 'paste' && /^https?:\/\/\S+$/.test(text) && box!.selectionStart !== box!.selectionEnd) apply((t, a, b) => link(t, a, b, text));
		else return;
		event.preventDefault();
	}
</script>

<div class="tools" role="toolbar" aria-label="Markdown marks">
	{#each TOOLS as [label, Icon, run] (label)}<button type="button" title={label} aria-label={label} onmousedown={(e) => e.preventDefault()} onclick={run}><Icon size={17} strokeWidth={1.75} /></button>{/each}
</div>
<textarea
	bind:this={box}
	aria-label="Markdown"
	spellcheck="true"
	placeholder="Write in markdown"
	{value}
	{@attach (node) => node.focus({ preventScroll: true })}
	oninput={(e) => onchange(e.currentTarget.value)}
	{onkeydown}
	onpaste={(e) => take(e, e.clipboardData)}
	ondrop={(e) => take(e, e.dataTransfer)}
></textarea>
<input
	bind:this={filePicker}
	type="file"
	accept="image/*"
	multiple
	hidden
	onchange={(e) => {
		const files = [...(e.currentTarget.files ?? [])];
		e.currentTarget.value = '';
		void addPictures(files);
	}}
/>

<style>
	textarea {
		display: block;
		width: 100%;
		min-height: 60dvh;
		field-sizing: content;
		resize: none;
		outline: none;
		font: 0.875rem/1.7 var(--mono) !important;
	}
	.tools {
		position: sticky;
		top: calc(var(--header-h) + var(--safe-top) + 0.5rem);
		z-index: 11;
		display: flex;
		width: max-content;
		max-width: 100%;
		margin: 0 0 1.25rem -0.25rem;
		padding: 0.25rem;
		border: 1px solid var(--rule);
		border-radius: 99px;
		background: var(--card);
	}
	button {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 50%;
		color: var(--hint);
		transition: background-color 0.15s, color 0.15s;
	}
	button:hover {
		background: var(--surf);
		color: var(--ink);
	}
	@media (min-width: 900px) {
		button { width: 2.125rem; height: 2.125rem; }
	}
</style>
