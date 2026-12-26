<script lang="ts">
	import type { Component } from 'svelte';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Eye from './Eye.svelte';
	import Note from './Note.svelte';
	import Sheet from './Sheet.svelte';
	import { errorMessage } from '$lib/api/errors';

	let {
		title,
		body,
		action,
		phrase = null,
		icon: Icon = Trash2,
		onconfirm,
		onclose
	}: {
		title: string;
		body: string;
		action: string;
		/** When set, it has to be typed first. */
		phrase?: string | null;
		/** What is about to happen, as a picture. The bin unless told otherwise. */
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		icon?: Component<any>;
		/** Throw to keep the dialog open with the reason. */
		onconfirm: () => Promise<void>;
		onclose: () => void;
	} = $props();

	let typed = $state('');
	let busy = $state(false);
	let error = $state('');
	const armed = $derived(!phrase || typed.trim().toLowerCase() === phrase);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!armed || busy) return;
		busy = true;
		error = '';
		try {
			await onconfirm();
			onclose();
		} catch (e) {
			error = errorMessage(e);
			busy = false;
		}
	}
</script>

<Sheet {title} {onclose}>
	<form onsubmit={submit}>
		<div class="what">
			<span class={['glyph', { armed: phrase && armed }]} aria-hidden="true"><Icon size={21} strokeWidth={1.75} /></span>
			<p>{body}</p>
		</div>
		{#if phrase}
			<label class="field">
				<span>Type <b>{phrase}</b> to confirm</span>
				<input class="input" data-autofocus autocomplete="off" autocapitalize="none" spellcheck="false" bind:value={typed} />
			</label>
		{/if}
		<Note of={error} />
		<div class="actions">
			<button type="button" class="btn btn--quiet" onclick={onclose}>Cancel</button>
			<button type="submit" class="btn btn--danger" disabled={!armed || busy}>{#if busy}<Eye open={1} from={0} mood="reading" size={16} />{/if}{busy ? 'Working…' : action}</button>
		</div>
	</form>
</Sheet>

<style>
	form {
		display: grid;
		gap: 1rem;
	}
	.what {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 1rem;
	}
	.what p {
		color: var(--muted);
		text-wrap: pretty;
	}
	.glyph {
		display: grid;
		place-items: center;
		align-self: start;
		width: 3rem;
		height: 3rem;
		border-radius: 1rem;
		background: var(--danger-bg);
		color: var(--danger);
		box-shadow: 0 0 32px -6px color-mix(in srgb, var(--danger) 55%, transparent);
		transition: box-shadow 0.4s, scale 0.4s var(--spring);
	}
	/* The word is right: from here it can really happen. */
	.armed {
		scale: 1.08;
		box-shadow: 0 0 44px 0 color-mix(in srgb, var(--danger) 60%, transparent);
	}
	.glyph :global(.lucide-trash > :nth-child(n + 4)) {
		transition: transform 0.5s var(--spring);
	}
	.armed :global(.lucide-trash > :nth-child(n + 4)) {
		transform: translateY(-2.5px) rotate(-22deg);
	}
	@media (prefers-reduced-motion: no-preference) {
		.glyph { animation: land 0.5s var(--spring) 0.08s backwards; }
		.glyph :global(svg) { animation: do-shake 0.5s 0.4s ease-out; }
	}
	@keyframes land {
		from { scale: 0.5; opacity: 0; }
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.5rem;
	}
</style>
