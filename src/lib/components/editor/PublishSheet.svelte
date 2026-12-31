<script lang="ts">
	import Feather from '@lucide/svelte/icons/feather';
	import { dashed, isAddress, LONGEST, shortAddress } from '$lib/address';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import type { EssaySession } from '$lib/editor/session.svelte';
	import { count, readTime } from '$lib/format';
	import EssayCover from '../EssayCover.svelte';
	import Eye from '../Eye.svelte';
	import Note from '../Note.svelte';
	import Sheet from '../Sheet.svelte';
	import TagInput from './TagInput.svelte';

	/** The last look before an essay goes out, and later the place to change how it is presented. */
	let {
		session,
		words,
		oncover,
		onsubmit,
		onclose
	}: {
		session: EssaySession;
		words: number;
		oncover: () => void;
		/** Throw to keep the sheet open with the reason. */
		onsubmit: (tags: string[], summary: string, address: string) => Promise<void>;
		onclose: () => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let tags = $state([...session.tags]);
	// svelte-ignore state_referenced_locally
	let summary = $state(session.summary);
	// svelte-ignore state_referenced_locally
	let address = $state(isAddress(session.slug) ? session.slug : '');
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
			await onsubmit(tags, summary.trim(), dashed(address));
			onclose();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	const formId = $props.id();
</script>

<Sheet title={live ? 'How it is shown' : 'Ready to publish?'} {onclose}>
	<form id={formId} onsubmit={submit}>
		<div class="card">
			<div><b>{session.title.trim() || 'Untitled'}</b><small>{count(words, 'word')}, {readTime(words)}</small></div>
			<button type="button" class={{ bare: !session.cover }} aria-label={session.cover ? 'Change the cover' : 'Add a cover'} onclick={oncover}>
				{#if session.cover}<EssayCover cover={session.cover} sizes="9rem" eager />{:else}<ImagePlus size={19} strokeWidth={1.6} /><span>Add a cover</span>{/if}
			</button>
		</div>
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
		<label class="field">
			<span>Address</span>
			<span class="input address">
				<span>/@{auth.username}/</span>
				<input
					maxlength={LONGEST}
					placeholder={shortAddress(session.title) || 'a short code'}
					autocapitalize="none"
					autocomplete="off"
					spellcheck="false"
					value={address}
					oninput={(e) => {
						const box = e.currentTarget;
						// A dash at the end is one on its way to the next word.
						address = dashed(box.value) + (/[^a-z0-9]$/i.test(box.value) && dashed(box.value) ? '-' : '');
						if (box.value !== address) box.value = address;
					}}
				/>
			</span>
			<small>{live ? 'Links with the one before it keep working.' : 'Leave empty to make it from the title.'}</small>
		</label>
		<Note of={error} />
	</form>
	{#snippet footer()}
		<button type="button" class="btn" onclick={onclose}>{live ? 'Cancel' : 'Not yet'}</button>
		<button type="submit" form={formId} class="btn btn--primary" disabled={busy}>{#if busy}<Eye open={1} from={0} mood="reading" size={16} />{:else if !live}<Feather size={15} />{/if}{busy ? 'Working…' : live ? 'Save' : 'Publish now'}</button>
	{/snippet}
</Sheet>

<style>
	form {
		display: grid;
		gap: 1.25rem;
	}
	.card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid;
		border-image: var(--hair);
	}
	.card div {
		display: grid;
		gap: 0.25rem;
		min-width: 0;
	}
	.card button {
		flex: none;
		width: 9rem;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: 0.875rem;
		transition: scale 0.25s var(--ease), background-color 0.2s;
	}
	.card button:active {
		scale: 0.97;
	}
	.card .bare {
		display: grid;
		place-items: center;
		align-content: center;
		gap: 0.3125rem;
		border: 1.5px dashed var(--feed-rule);
		font: 480 0.8125rem/1 var(--ui);
		color: var(--hint);
	}
	.card .bare:hover {
		background: var(--surf);
		color: var(--ink);
	}
	.card b {
		font: 400 1.25rem/1.25 var(--title);
		overflow-wrap: anywhere;
	}
	.address {
		display: flex;
		align-items: center;
		overflow: hidden;
	}
	.address:focus-within {
		background: var(--card);
		border-color: var(--lilac);
		box-shadow: 0 0 0 4px var(--lilac-tint);
	}
	/* The size a field has under a finger, so that both halves stand on one line. */
	@media (pointer: coarse) {
		.address {
			font-size: 1rem;
		}
	}
	.address span {
		flex: 0 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--hint);
	}
	.address input {
		flex: 1 1 8rem;
		min-width: 0;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		color: inherit;
		outline: none;
	}
	small {
		font-size: 0.75rem;
		color: var(--hint);
	}
</style>
