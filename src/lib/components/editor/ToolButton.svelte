<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import type { Tool } from '$lib/editor/tools';

	/** Tiptap changes in place, so `revision` says when to ask it again. */
	let { tool, editor, revision, round = false }: { tool: Tool; editor: Editor | undefined; revision: number; round?: boolean } = $props();
	const Icon = $derived(tool.icon);
	const ask = (question: Tool['on']) => (void revision, Boolean(editor && question?.(editor)));
</script>

<!-- Keep the selection (and the phone keyboard) while it is pressed. -->
<button
	type="button"
	class={{ round }}
	title={tool.label}
	aria-label={tool.label}
	aria-pressed={tool.on ? ask(tool.on) : undefined}
	disabled={ask(tool.off)}
	onpointerdown={(e) => e.pointerType === 'mouse' && e.preventDefault()}
	onmousedown={(e) => e.preventDefault()}
	onclick={() => editor && tool.run(editor)}><Icon size={17} strokeWidth={1.75} /></button
>

<style>
	button {
		display: grid;
		place-items: center;
		width: 2.125rem;
		height: 2.125rem;
		border-radius: 0.75rem;
		color: var(--hint);
		transition: color 0.15s, background-color 0.15s, scale 0.2s var(--ease);
	}
	.round {
		border-radius: 50%;
	}
	button:hover:not(:disabled) {
		color: var(--ink);
	}
	button:active:not(:disabled) {
		scale: 0.88;
	}
	button[aria-pressed='true'] {
		background: var(--surf);
		color: var(--ink);
	}
	button:disabled {
		opacity: 0.35;
	}
</style>
