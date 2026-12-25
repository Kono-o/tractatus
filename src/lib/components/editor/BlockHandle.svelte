<script lang="ts">
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import Plus from '@lucide/svelte/icons/plus';
	import type { Editor } from '@tiptap/core';
	import { NodeSelection, TextSelection } from '@tiptap/pm/state';
	import { BLOCK, LISTS, heading, quote, subheading, text, type Tool } from '$lib/editor/tools';
	import Lightbulb from '@lucide/svelte/icons/lightbulb';
	import type { Block } from './BlockMenu.svelte';

	/** Beside whatever the mouse is over: a way to add below it, and a grip to drag it or change it. */
	let { editor, revision, oninsert, onact }: { editor: Editor; revision: number; oninsert: (rect: DOMRect) => void; onact: (rect: DOMRect, actions: Block[]) => void } = $props();

	const HEIGHT = 28;
	let at = $state.raw<{ pos: number; element: HTMLElement; top: number } | null>(null);
	let box = $state<HTMLElement>();
	let held = false;

	/** Level with the first line, not with the middle. */
	function topOf(element: HTMLElement): number {
		const first = element.matches('.callout, ul, ol, blockquote') ? (element.querySelector<HTMLElement>('p, h2, h3') ?? element) : element;
		const line = Math.min(parseFloat(getComputedStyle(first).lineHeight) || first.offsetHeight, first.offsetHeight || HEIGHT);
		const [a, b] = [first.getBoundingClientRect().top, editor.view.dom.getBoundingClientRect().top];
		return a - b + (line - HEIGHT) / 2;
	}

	function look(event: PointerEvent) {
		if (event.pointerType !== 'mouse' || event.buttons || held || box?.contains(event.target as Node)) return;
		const { dom, state } = editor.view;
		const { left, right, top, bottom } = dom.getBoundingClientRect();
		const { clientX: x, clientY: y } = event;
		if (x < left - 80 || x > right + 24 || y < top || y > bottom) return void (at = null);
		let element = document.elementFromPoint((left + right) / 2, y) as HTMLElement | null;
		if (!element || element === dom) return;
		if (!dom.contains(element)) return void (at = null);
		while (element!.parentElement !== dom) element = element!.parentElement;
		if (element === at?.element) return;
		let pos = -1;
		state.doc.forEach((_node, offset) => {
			if (pos < 0 && editor.view.nodeDOM(offset) === element) pos = offset;
		});
		at = pos < 0 ? null : { pos, element: element!, top: topOf(element!) };
	}

	$effect(() => {
		void revision;
		if (at && editor.view.nodeDOM(at.pos) !== at.element) at = null;
	});

	function add() {
		const { state, view } = editor;
		const node = at && state.doc.nodeAt(at.pos);
		if (!at || !node) return;
		const bare = node.type.name === 'paragraph' && !node.content.size;
		const spot = bare ? at.pos : at.pos + node.nodeSize;
		const { tr } = state;
		if (!bare) tr.insert(spot, state.schema.nodes.paragraph.create());
		view.dispatch(tr.setSelection(TextSelection.create(tr.doc, spot + 1)).scrollIntoView());
		view.focus();
		const { left, top, bottom } = view.coordsAtPos(spot + 1);
		oninsert(new DOMRect(left, top, 1, bottom - top));
	}

	const callout: Tool = { label: 'Callout', icon: Lightbulb, run: (e) => e.chain().focus().setCallout('note').run() };
	const whole = (pos: number) => editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
	function act(event: MouseEvent & { currentTarget: HTMLElement }) {
		if (!at) return;
		const { pos } = at;
		const node = editor.state.doc.nodeAt(pos);
		if (!node) return;
		whole(pos);
		const words = node.isTextblock || /List$|blockquote/.test(node.type.name);
		const inside = (tool: Tool): Block => ({
			label: tool.label, hint: '', also: '', icon: tool.icon,
			run: () => {
				const { doc, tr } = editor.state;
				const end = pos + (doc.nodeAt(pos)?.nodeSize ?? 2) - 1;
				editor.view.dispatch(tr.setSelection(TextSelection.between(doc.resolve(pos + 1), doc.resolve(end))));
				tool.run(editor);
				editor.commands.setTextSelection(editor.state.selection.to);
			}
		});
		const self = (tool: Tool): Block => ({ label: tool.label, hint: '', also: '', icon: tool.icon, danger: tool.label === 'Delete', run: () => tool.run(editor) });
		onact(event.currentTarget.getBoundingClientRect(), [
			...(words ? [text, heading, subheading, quote, ...LISTS, callout].filter((t) => t !== text || node.type.name !== 'paragraph').map(inside) : []),
			...BLOCK.filter((t) => !/^Move (in|out)$/.test(t.label) && !t.off?.(editor)).map(self)
		]);
	}

	function drag(event: DragEvent) {
		if (!at || !event.dataTransfer) return;
		held = true;
		whole(at.pos);
		const { view } = editor;
		const selection = view.state.selection as NodeSelection;
		const slice = selection.content();
		event.dataTransfer.setData('text/html', view.serializeForClipboard(slice).dom.innerHTML);
		event.dataTransfer.effectAllowed = 'move';
		event.dataTransfer.setDragImage(at.element, 0, 0);
		// ProseMirror takes it from here: where it may land, the line that shows it, and the move itself.
		view.dragging = { slice, move: true, node: selection } as unknown as typeof view.dragging;
	}
	function drop() {
		held = false;
		at = null;
		setTimeout(() => !editor.isDestroyed && (editor.view.dragging = null), 50);
	}
</script>

<svelte:window onpointermove={look} onkeydown={() => (at = null)} />

{#if at}
	<div class="handle" bind:this={box} style:top="{at.top}px" contenteditable="false">
		<button type="button" tabindex="-1" aria-label="Add below" title="Add below" data-opens-blocks onmousedown={(e) => e.preventDefault()} onclick={add}><Plus size={17} /></button>
		<button type="button" tabindex="-1" class="grip" aria-label="Change or move" title="Drag to move, press to change" draggable="true" data-opens-blocks ondragstart={drag} ondragend={drop} onclick={act}><GripVertical size={16} /></button>
	</div>
{/if}

<style>
	.handle {
		position: absolute;
		right: calc(100% + 0.375rem);
		display: flex;
		animation: fade-in 0.15s;
	}
	/* The way from the text to the grip must not lead over nothing. */
	.handle::after {
		content: '';
		position: absolute;
		inset: -0.5rem -0.5rem -0.5rem 100%;
	}
	button {
		display: grid;
		place-items: center;
		width: 1.625rem;
		height: 1.75rem;
		border-radius: 0.5rem;
		color: var(--hint);
		transition: background-color 0.15s, color 0.15s;
	}
	.grip {
		width: 1.25rem;
		cursor: grab;
	}
	.grip:active {
		cursor: grabbing;
	}
	button:hover {
		background: var(--surf);
		color: var(--ink);
	}
</style>
