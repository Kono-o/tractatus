<script lang="ts">
	import { ALT as alt, MOD as mod } from '$lib/editor/keys';
	import Sheet from '../Sheet.svelte';

	let { onclose }: { onclose: () => void } = $props();

	const GROUPS: [string, [string, string][]][] = [
		['As you type', [['/', 'Insert anything'], ['[[', 'A book or an essay, by name'], ['@', 'A reader'], ['An address, then Enter', 'Song, video or post'], ['## and a space', 'Heading'], ['- or 1. and a space', 'List'], ['[ ] and a space', 'Checklist'], ['> and a space', 'Quote'], ['``` and a space', 'Code block'], ['> [!tip] and a space', 'Callout'], ['---', 'Divider'], ['$x^2$', 'Formula'], ['**bold**, *italic*', 'Marks'], ['==light==, ||hidden||', 'Highlight, spoiler']]],
		['Keys', [[`${mod} B, I`, 'Bold, italic'], [`${mod} K`, 'Link'], [`${mod} S`, 'Save now'], [`${mod} Z`, 'Undo'], [`${mod} Shift Z`, 'Redo'], [`${alt} ↑, ↓`, 'Move a paragraph'], [`${mod} D`, 'Duplicate a paragraph'], [`${mod} Alt F`, 'Footnote'], [`${mod} Alt N`, 'Callout'], [`${mod} Alt T`, 'Folded section'], [`${mod} Shift X`, 'Spoiler'], [`${mod} \\`, 'Clear formatting'], ['Tab', 'Next cell, or indent a list'], [`${mod} /`, 'This list']]]
	];
</script>

<Sheet title="Writing shortcuts" wide {onclose}>
	<div class="groups">
		{#each GROUPS as [name, rows] (name)}
			<section>
				<h3 class="section-title">{name}</h3>
				<dl>{#each rows as [keys, does] (keys)}<div><dt>{does}</dt><dd><kbd>{keys}</kbd></dd></div>{/each}</dl>
			</section>
		{/each}
	</div>
	<p>Paste or drop pictures, markdown, or text from another editor. It keeps its shape. With a mouse, drag a paragraph by the grip beside it.</p>
</Sheet>

<style>
	.groups {
		display: grid;
		gap: 1.5rem 2.5rem;
	}
	dl div {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-block: 0.5625rem;
		border-bottom: 1px solid;
		border-image: var(--hair);
		font-size: 0.875rem;
	}
	kbd {
		padding: 0.1875rem 0.5rem;
		border-radius: 0.5rem;
		background: var(--surf);
		font: 0.75rem/1.4 var(--mono);
		color: var(--muted);
	}
	p {
		margin-top: 1.25rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	@media (min-width: 640px) {
		.groups {
			grid-template-columns: 1fr 1fr;
		}
	}
</style>
