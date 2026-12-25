<script lang="ts">
	import { errorMessage } from '$lib/api/errors';
	import type { EssaySession } from '$lib/editor/session.svelte';
	import { count, readTime } from '$lib/format';
	import { unfold } from '$lib/motion';
	import Sheet from '../Sheet.svelte';
	import TagInput from './TagInput.svelte';

	/** The last look before an essay goes out, and later the place to change how it is presented. */
	let {
		session,
		words,
		onsubmit,
		onclose
	}: {
		session: EssaySession;
		words: number;
		/** Throw to keep the sheet open with the reason. */
		onsubmit: (tags: string[], summary: string) => Promise<void>;
		onclose: () => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let tags = $state([...session.tags]);
	// svelte-ignore state_referenced_locally
	let summary = $state(session.summary);
	let input = $state<TagInput>();
	let busy = $state(false);
	let error = $state('');
	const live = $derived(session.isPublic);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		input?.commit();
		busy = true;
		error = '';
		try {
			await onsubmit(tags, summary.trim());
			onclose();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<Sheet title={live ? 'Tags and summary' : 'Ready to publish?'} {onclose}>
	<form id="publish-form" onsubmit={submit}>
		{#if !live}
			<div class="card">
				<b>{session.title.trim() || 'Untitled'}</b>
				<small>{count(words, 'word')}, {readTime(words)}</small>
			</div>
		{/if}
		<div class="field">
			<span class="label">Tags</span>
			<TagInput bind:this={input} bind:value={tags} />
			<small>Up to five. They help people who do not know you find it.</small>
		</div>
		<label class="field">
			<span>Summary</span>
			<textarea class="input" rows="3" maxlength="300" placeholder="Leave empty to use the opening lines" bind:value={summary}></textarea>
			<small>Shown in feeds and wherever the link is shared.{summary.length > 220 ? ` ${300 - summary.length} characters left.` : ''}</small>
		</label>
		{#if error}<p class="alert" role="alert" transition:unfold>{error}</p>{/if}
	</form>
	{#snippet footer()}
		<button type="button" class="btn" onclick={onclose}>{live ? 'Cancel' : 'Not yet'}</button>
		<button type="submit" form="publish-form" class="btn btn--primary" disabled={busy}>{busy ? 'Working…' : live ? 'Save' : 'Publish now'}</button>
	{/snippet}
</Sheet>

<style>
	form {
		display: grid;
		gap: 1.25rem;
	}
	.card {
		display: grid;
		gap: 0.25rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid var(--rule);
	}
	.card b {
		font: 400 1.25rem/1.25 var(--title);
		overflow-wrap: anywhere;
	}
	small {
		font-size: 0.75rem;
		color: var(--hint);
	}
</style>
