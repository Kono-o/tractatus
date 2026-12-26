<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import { NodeSelection } from '@tiptap/pm/state';
	import { around } from '$lib/editor/blocks';
	import { become } from '$lib/editor/cards';
	import { embedOf } from '$lib/markdown/embeds';
	import { TABLE_LANG } from '$lib/markdown/editor-html';
	import { CALLOUTS, CALLOUT_NAMES, type CalloutKind } from '$lib/markdown/grammar';
	import { swap } from '$lib/motion';

	/** What can be done with the thing the cursor is in, for the few things that need it. */
	let {
		editor,
		revision,
		onpicture,
		oncard,
		oncover
	}: {
		editor: Editor;
		revision: number;
		onpicture: (pos: number, src: string, alt: string) => void;
		oncard: (pos: number, title: string, description: string) => void;
		/** Makes a picture stand for the whole essay. */
		oncover?: (src: string) => void;
	} = $props();

	const LANGUAGES = ['bash', 'c', 'cpp', 'csharp', 'css', 'diff', 'go', 'graphql', 'java', 'javascript', 'json', 'kotlin', 'lua', 'markdown', 'perl', 'php', 'python', 'r', 'ruby', 'rust', 'scss', 'sql', 'swift', 'typescript', 'xml', 'yaml'];
	type Act = [label: string, run: () => void, on?: boolean];
	interface Place {
		name: string;
		acts: Act[];
		language?: string;
	}

	const chain = () => editor.chain().focus();
	const remove: Act = ['Remove', () => chain().deleteSelection().run()];

	const place = $derived.by((): Place | null => {
		void revision;
		const { selection } = editor.state;
		if (selection instanceof NodeSelection) {
			const { node, from: pos } = selection;
			const { attrs } = node;
			if (node.type.name === 'image') {
				const row = around(editor.state, 'gallery');
				const size = (label: string, wanted: 'wide' | 'small' | null): Act => [label, () => editor.commands.sizePicture(wanted), attrs.size === wanted];
				return {
					name: 'Picture',
					acts: [
						[attrs.alt ? 'Description' : 'Describe it for people who cannot see it', () => onpicture(pos, attrs.src, attrs.alt ?? '')],
						...(row ? [['Put below each other', () => editor.commands.splitGallery()] as Act] : [size('Small', 'small'), size('Column', null), size('Wide', 'wide')]),
						...(editor.can().joinPictures() ? [['Side by side', () => editor.commands.joinPictures()] as Act] : []),
						...(oncover ? [['Use as cover', () => oncover(attrs.src)] as Act] : []),
						remove
					]
				};
			}
			if (node.type.name === 'embed' || node.type.name === 'card') {
				const href = String(attrs.url ?? attrs.href);
				const card = node.type.name === 'card';
				return {
					name: card ? 'Card' : (embedOf(href)?.name ?? 'Player'),
					acts: [
						...(card ? [['Edit', () => oncard(pos, attrs.title, attrs.description)] as Act] : [['As a card', () => become(editor, pos, 'card')] as Act]),
						...(card && embedOf(href) ? [['As a player', () => become(editor, pos, 'embed')] as Act] : []),
						['As a link', () => become(editor, pos, 'link')],
						['Open', () => window.open(href, '_blank', 'noopener')],
						remove
					]
				};
			}
			return null;
		}
		if (editor.isActive('table'))
			return {
				name: 'Table',
				acts: [
					['Row above', () => chain().addRowBefore().run()],
					['Row below', () => chain().addRowAfter().run()],
					['Column left', () => chain().addColumnBefore().run()],
					['Column right', () => chain().addColumnAfter().run()],
					['Delete row', () => chain().deleteRow().run()],
					['Delete column', () => chain().deleteColumn().run()],
					['Delete table', () => chain().deleteTable().run()]
				]
			};
		if (editor.isActive('codeBlock')) return { name: 'Code block', acts: [], language: (editor.getAttributes('codeBlock').language as string | null) ?? '' };
		const box = around(editor.state, 'callout');
		if (box) {
			const { kind, fold } = box.node.attrs as { kind: CalloutKind; fold: string | null };
			const plain = kind === 'toggle';
			return {
				name: 'Callout',
				acts: [
					...CALLOUTS.map((k): Act => [k === 'toggle' ? 'Folded' : CALLOUT_NAMES[k], () => chain().setCallout(k, k === 'toggle' ? 'shut' : plain ? null : (fold as 'open' | 'shut' | null)).run(), k === kind]),
					...(plain ? [] : [['Can be folded', () => chain().setCallout(kind, fold ? null : 'open').run(), Boolean(fold)] as Act]),
					['Remove the box', () => chain().unsetCallout().run()]
				]
			};
		}
		return null;
	});
</script>

{#if place}
	<div class="context" role="toolbar" aria-label={place.name} in:swap={{ duration: 180, y: 0 }}>
		{#each place.acts as [label, act, on] (label)}<button type="button" aria-pressed={on} onmousedown={(e) => e.preventDefault()} onclick={act}>{label}</button>{/each}
		{#if place.language === TABLE_LANG}<span>A table, as markdown</span>
		{:else if place.language !== undefined}
			<label>Language
				<select value={LANGUAGES.includes(place.language) ? place.language : ''} onchange={(e) => chain().updateAttributes('codeBlock', { language: e.currentTarget.value || null }).run()}>
					<option value="">{place.language && !LANGUAGES.includes(place.language) ? place.language : 'None'}</option>
					{#each LANGUAGES as language (language)}<option value={language}>{language}</option>{/each}
				</select>
			</label>
		{/if}
	</div>
{/if}

<style>
	.context {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.25rem 0.5rem;
		overflow-x: auto;
		overscroll-behavior: contain;
		scrollbar-width: none;
		border-bottom: 1px solid;
		border-image: var(--hair);
		background: var(--card);
		font-size: 0.8125rem;
		color: var(--muted);
	}
	button,
	label,
	span {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex: none;
		min-height: 2.75rem;
		padding-inline: 0.75rem;
		border-radius: 99px;
		white-space: nowrap;
		transition: background-color 0.2s, color 0.2s;
	}
	button:hover,
	[aria-pressed='true'] {
		background: var(--surf);
		color: var(--ink);
	}
	select {
		padding: 0.25rem;
		border: 1px solid var(--rule);
		border-radius: 0.5rem;
		background: var(--card);
		font: 0.75rem var(--mono) !important;
	}
	@media (min-width: 900px) {
		/* Over the page, not in it: the text must not move under a click. */
		.context {
			position: absolute;
			inset: 100% auto auto 50%;
			max-width: calc(100% - 2rem);
			margin-top: 0.5rem;
			padding: 0.25rem;
			translate: -50% 0;
			border: 1px solid var(--rule);
			border-radius: 99px;
			box-shadow: var(--shadow);
		}
		button,
		label,
		span {
			min-height: 1.875rem;
		}
	}
</style>
