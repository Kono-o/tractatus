<script lang="ts">
	import Sheet from './Sheet.svelte';
	import { unfold } from '$lib/motion';
	import { errorMessage } from '$lib/api/errors';

	let {
		title,
		body,
		action,
		phrase = null,
		onconfirm,
		onclose
	}: {
		title: string;
		body: string;
		action: string;
		/** When set, it has to be typed first. */
		phrase?: string | null;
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
		<p>{body}</p>
		{#if phrase}
			<label class="field">
				<span>Type <b>{phrase}</b> to confirm</span>
				<input class="input" data-autofocus autocomplete="off" autocapitalize="none" spellcheck="false" bind:value={typed} />
			</label>
		{/if}
		{#if error}<p class="alert" role="alert" transition:unfold>{error}</p>{/if}
		<div class="actions">
			<button type="button" class="btn btn--quiet" onclick={onclose}>Cancel</button>
			<button type="submit" class="btn btn--danger" disabled={!armed || busy}>{busy ? 'Working…' : action}</button>
		</div>
	</form>
</Sheet>

<style>
	form {
		display: grid;
		gap: 1rem;
	}
	p:first-child {
		color: var(--muted);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.5rem;
	}
</style>
