<script lang="ts" module>
	/** `pos` is where the thing being changed stands; null when it is new. */
	export type Dialog =
		| { kind: 'link'; href: string; text: string; editing: boolean; bare: boolean }
		| { kind: 'image'; src: string; alt: string; pos: number | null }
		| { kind: 'math'; latex: string; display: boolean; pos: number | null }
		| { kind: 'embed'; address: string; card: boolean }
		| { kind: 'card'; title: string; description: string; pos: number };
</script>

<script lang="ts">
	import Upload from '@lucide/svelte/icons/upload';
	import type { Editor } from '@tiptap/core';
	import katex from 'katex';
	import { addCard, addEmbed, wholeAddress } from '$lib/editor/cards';
	import { embedOf } from '$lib/markdown/embeds';
	import { safeImage } from '$lib/markdown/grammar';
	import { unfold } from '$lib/motion';
	import Sheet from '../Sheet.svelte';

	/** For what cannot be typed straight into the page. */
	let { editor, dialog, onclose, onfiles }: { editor: Editor; dialog: Dialog; onclose: () => void; onfiles: (files: File[]) => void } = $props();

	// svelte-ignore state_referenced_locally
	const form = $state({ ...dialog });
	let problem = $state('');
	let filePicker = $state<HTMLInputElement>();

	const TITLES = { link: 'Link', image: 'Picture', math: 'Formula', embed: 'Music, video or a card', card: 'Card' };
	const isNew = $derived(form.kind === 'embed' || (form.kind === 'link' ? !form.editing : form.pos === null));

	const address = $derived(form.kind === 'embed' ? wholeAddress(form.address) : null);
	const player = $derived(address && embedOf(address));
	const WHAT = { video: 'A video', player: 'A player', post: 'A post', audio: 'A sound file', film: 'A video file' };

	const preview = $derived.by(() => {
		if (form.kind !== 'math' || !form.latex.trim()) return { html: '', error: '' };
		try {
			return { html: katex.renderToString(form.latex, { displayMode: form.display, throwOnError: true }), error: '' };
		} catch (e) {
			return { html: '', error: e instanceof Error ? e.message.replace(/^KaTeX parse error: /, '') : 'That formula does not parse.' };
		}
	});

	function apply(event: SubmitEvent) {
		event.preventDefault();
		const chain = editor.chain().focus();
		if (form.kind === 'link') {
			const href = wholeAddress(form.href);
			if (!href) return void (problem = 'That is not a web address.');
			if (form.bare) chain.insertContent([{ type: 'text', text: form.text.trim() || form.href.trim(), marks: [{ type: 'link', attrs: { href } }] }, { type: 'text', text: ' ' }]).run();
			else chain.extendMarkRange('link').setLink({ href }).run();
		} else if (form.kind === 'image') {
			const src = safeImage(form.src.trim());
			if (!src) return void (problem = 'Use the full https:// address of the picture.');
			const alt = form.alt.trim() || null;
			if (form.pos === null) chain.setImage({ src, alt: alt ?? '' }).run();
			else chain.updateAttributes('image', { src, alt }).run();
		} else if (form.kind === 'embed') {
			if (!address || !/^(https?:|\/)/.test(address)) return void (problem = 'That is not a web address.');
			if (player && !form.card) addEmbed(editor, address);
			else addCard(editor, address);
		} else if (form.kind === 'card') {
			if (!form.title.trim()) return void (problem = 'Give it a title.');
			chain.updateAttributes('card', { title: form.title.trim(), description: form.description.trim() }).run();
		} else {
			const latex = form.latex.trim();
			if (!latex) return void (problem = 'Write a formula first.');
			const { pos, display } = form;
			const before = pos === null ? null : (dialog as typeof form).display;
			if (pos === null) (display ? chain.insertBlockMath({ latex }) : chain.insertInlineMath({ latex })).run();
			else if (display === before) (display ? chain.updateBlockMath({ latex, pos }) : chain.updateInlineMath({ latex, pos })).run();
			else chain.deleteRange({ from: pos, to: pos + 1 }).insertContentAt(pos, { type: display ? 'blockMath' : 'inlineMath', attrs: { latex } }).run();
		}
		onclose();
	}

	function remove() {
		if (form.kind === 'link') editor.chain().focus().extendMarkRange('link').unsetLink().run();
		else if (form.kind === 'math' && form.pos !== null) editor.chain().focus().deleteRange({ from: form.pos, to: form.pos + 1 }).run();
		onclose();
	}
</script>

<Sheet title={TITLES[form.kind]} {onclose}>
	<form id="editor-dialog" onsubmit={apply} oninput={() => (problem = '')} novalidate>
		{#if form.kind === 'link'}
			<label class="field"><span>Address</span><input class="input" type="url" inputmode="url" autocapitalize="none" autocomplete="off" placeholder="https://" data-autofocus bind:value={form.href} /></label>
			{#if form.bare}<label class="field"><span>Text</span><input class="input" bind:value={form.text} /></label>{/if}
		{:else if form.kind === 'image'}
			{#if form.pos === null}
				<button type="button" class="btn btn--primary btn--block" data-autofocus onclick={() => filePicker?.click()}><Upload size={15} />Choose from this device</button>
				<p class="hint">You can also paste or drop pictures straight into the text. Or use one that is already on the web:</p>
			{/if}
			<label class="field"><span>Address of the picture</span><input class="input" type="url" inputmode="url" autocapitalize="none" autocomplete="off" placeholder="https://" bind:value={form.src} /></label>
			<label class="field"><span>Description, for people who cannot see it</span><input class="input" data-autofocus={form.pos !== null || undefined} bind:value={form.alt} /></label>
		{:else if form.kind === 'embed'}
			<label class="field"><span>Address</span><input class="input" type="url" inputmode="url" autocapitalize="none" autocomplete="off" placeholder="https://" data-autofocus bind:value={form.address} /></label>
			{#if player}
				<div class="segments" role="group" aria-label="Show it as" transition:unfold>
					<button type="button" aria-pressed={!form.card} onclick={() => form.kind === 'embed' && (form.card = false)}>{WHAT[player.kind].slice(2).replace(/^./, (c) => c.toUpperCase())}</button>
					<button type="button" aria-pressed={form.card} onclick={() => form.kind === 'embed' && (form.card = true)}>Card</button>
				</div>
			{/if}
			<p class="hint" aria-live="polite">
				{#if player && !form.card}{WHAT[player.kind]}{player.kind === 'audio' || player.kind === 'film' ? '' : ` from ${player.name}`}, played right in the essay.
				{:else if address && (player || /\.\w/.test(address))}A card with the title, a line about it and its picture.
				{:else}Songs, albums and podcasts from Spotify, Apple Music, SoundCloud, Deezer and TIDAL. Videos from YouTube, Vimeo and TikTok. Posts from X and Instagram. Anything else becomes a card.{/if}
			</p>
		{:else if form.kind === 'card'}
			<label class="field"><span>Title</span><input class="input" maxlength="200" data-autofocus bind:value={form.title} /></label>
			<label class="field"><span>Line below it</span><textarea class="input" rows="2" maxlength="300" bind:value={form.description}></textarea></label>
		{:else}
			<label class="field"><span>LaTeX</span><textarea class="input latex" rows="3" spellcheck="false" autocapitalize="none" placeholder={'e^{i\\pi} + 1 = 0'} data-autofocus bind:value={form.latex}></textarea></label>
			<label class="check"><input type="checkbox" bind:checked={form.display} />On its own line</label>
			<div class="preview" aria-live="polite">
				<!-- KaTeX output; it escapes its input. -->
				{#if preview.html}{@html preview.html}{:else if preview.error}<small>{preview.error}</small>{/if}
			</div>
		{/if}
		{#if problem}<p class="alert" role="alert" transition:unfold>{problem}</p>{/if}
	</form>
	{#snippet footer()}
		{#if !isNew && (form.kind === 'link' || form.kind === 'math')}<button type="button" class="btn btn--danger first" onclick={remove}>{form.kind === 'link' ? 'Remove link' : 'Remove'}</button>{/if}
		<button type="button" class="btn" onclick={onclose}>Cancel</button>
		<button type="submit" form="editor-dialog" class="btn btn--primary">{isNew ? 'Insert' : 'Save'}</button>
	{/snippet}
</Sheet>
<input
	bind:this={filePicker}
	type="file"
	accept="image/*"
	multiple
	hidden
	onchange={(e) => {
		const files = [...(e.currentTarget.files ?? [])];
		e.currentTarget.value = '';
		if (!files.length) return;
		onclose();
		onfiles(files);
	}}
/>

<style>
	form {
		display: grid;
		gap: 1rem;
	}
	.hint {
		font-size: 0.8125rem;
		line-height: 1.5;
		color: var(--hint);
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
</style>
