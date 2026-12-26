<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import ALargeSmall from '@lucide/svelte/icons/a-large-small';
	import Plus from '@lucide/svelte/icons/plus';
	import type { Editor } from '@tiptap/core';
	import { ALIGN, BLOCK, LISTS, MARKS, bold, clear, heading, italic, quote, redo, subheading, text, undo, type Tool, type toolkit } from '$lib/editor/tools';
	import { unfold } from '$lib/motion';
	import ToolButton from './ToolButton.svelte';

	/** Along the top on a wide screen. On a phone it sits on the keyboard, one row, with the rest a press away. */
	let {
		editor,
		revision,
		kit,
		inserting,
		styling = $bindable(false),
		oninsert
	}: { editor: Editor | undefined; revision: number; kit: ReturnType<typeof toolkit>; inserting: boolean; /** The phone's panel of styles is open. */ styling?: boolean; oninsert: (rect: DOMRect) => void } = $props();

	const wide = new MediaQuery('min-width: 900px', true);
	const STYLES = [text, heading, subheading, quote];
	const ROWS: Tool[][] = [MARKS, [...LISTS, ...ALIGN, clear], [...BLOCK]];
	const on = (tool: Tool) => (void revision, Boolean(editor && tool.on?.(editor)));
</script>

{#snippet insert()}
	<button
		type="button"
		class="insert"
		title="Insert"
		aria-label="Insert"
		aria-expanded={inserting}
		data-opens-blocks
		onmousedown={(e) => e.preventDefault()}
		onclick={(e) => ((styling = false), oninsert(e.currentTarget.getBoundingClientRect()))}><Plus size={19} strokeWidth={2} /></button
	>
{/snippet}
{#snippet tools(all: Tool[])}{#each all as tool (tool.label)}<ToolButton {tool} {editor} {revision} />{/each}{/snippet}

{#if wide.current}
	<div class="tools" role="toolbar" aria-label="Formatting">
		<div role="group">{@render insert()}</div>
		{#each kit.groups as group, i (i)}<div role="group">{@render tools(group)}</div>{/each}
	</div>
{:else}
	{#if styling}
		<div class="panel" id="editor-styles" role="toolbar" aria-label="Styles" transition:unfold={{ duration: 220 }}>
			<div class="styles">
				{#each STYLES as style (style.label)}
					<button type="button" aria-pressed={on(style)} onmousedown={(e) => e.preventDefault()} onclick={() => editor && style.run(editor)}>{style.label}</button>
				{/each}
			</div>
			{#each ROWS as row, i (i)}<div class="row">{@render tools(row)}</div>{/each}
		</div>
	{/if}
	<div class="tools phone" role="toolbar" aria-label="Formatting">
		{@render insert()}
		<button type="button" title="Styles" aria-label="Styles" aria-expanded={styling} aria-controls="editor-styles" onmousedown={(e) => e.preventDefault()} onclick={() => (styling = !styling)}><ALargeSmall size={21} strokeWidth={1.75} /></button>
		{@render tools([bold, italic, kit.link, kit.picture, undo, redo])}
	</div>
{/if}

<style>
	.tools {
		display: flex;
		justify-content: safe center;
		padding: 0.25rem 1rem;
		overflow-x: auto;
		scrollbar-width: none;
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
	.phone {
		justify-content: space-between;
		padding: 0.25rem 0.5rem;
	}
	.tools > button,
	.insert {
		display: grid;
		place-items: center;
		width: 2.125rem;
		height: 2.125rem;
		border-radius: 0.75rem;
		color: var(--hint);
		transition: color 0.2s, background-color 0.2s, scale 0.2s var(--ease);
	}
	.phone > :global(button) {
		width: 2.75rem;
		height: 2.75rem;
	}
	.tools > button:active,
	.insert:active {
		scale: 0.88;
	}
	.tools .insert {
		background: var(--lilac-tint);
		color: var(--lilac);
	}
	.insert :global(svg) {
		transition: rotate 0.3s var(--spring);
	}
	.insert[aria-expanded='true'] :global(svg) {
		rotate: 45deg;
	}
	.phone > button[aria-expanded='true']:not(.insert) {
		background: var(--surf);
		color: var(--ink);
	}
	.panel {
		border-bottom: 1px solid;
		border-image: var(--hair);
	}
	.styles,
	.row {
		display: flex;
		justify-content: space-between;
		gap: 0.375rem;
		padding: 0.25rem 0.5rem;
	}
	.styles {
		padding-top: 0.5rem;
	}
	.styles button {
		flex: 1 1 auto;
		min-height: 2.5rem;
		padding-inline: 0.5rem;
		border-radius: 99px;
		background: var(--surf);
		font: 520 0.875rem/1 var(--ui);
		color: var(--muted);
		transition: background-color 0.2s, color 0.2s;
	}
	.styles button[aria-pressed='true'] {
		background: var(--ink);
		color: var(--bg);
	}
	.row > :global(button) {
		flex: 1 1 0;
		height: 2.75rem;
	}
	@media (max-width: 359px) {
		.phone { padding-inline: 0; }
		.phone > :global(button) { width: 2.5rem; }
	}
</style>
