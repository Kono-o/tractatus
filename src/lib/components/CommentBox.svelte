<script lang="ts">
	import { errorMessage } from '$lib/api/errors';
	import { unfold } from '$lib/motion';

	let {
		label,
		action = 'Comment',
		autofocus = false,
		send,
		oncancel
	}: { label: string; action?: string; autofocus?: boolean; send: (body: string) => Promise<void>; oncancel?: () => void } = $props();

	const MAX = 2000;
	let body = $state('');
	let busy = $state(false);
	let error = $state('');

	async function submit(event?: SubmitEvent) {
		event?.preventDefault();
		if (busy || !body.trim()) return;
		busy = true;
		error = '';
		try {
			await send(body);
			body = '';
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<form onsubmit={submit}>
	<textarea
		class="input"
		rows="1"
		placeholder={label}
		aria-label={label}
		maxlength={MAX}
		bind:value={body}
		{@attach (node) => {
			if (autofocus) node.focus();
		}}
		onkeydown={(e) => {
			if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit();
			if (e.key === 'Escape' && !body) oncancel?.();
		}}
	></textarea>
	{#if error}<p class="alert" role="alert" transition:unfold>{error}</p>{/if}
	{#if body || oncancel}
		<div class="actions" transition:unfold>
			{#if body.length > MAX - 200}<span>{MAX - body.length}</span>{/if}
			{#if oncancel}<button type="button" class="btn btn--quiet" onclick={oncancel}>Cancel</button>{/if}
			<button class="btn btn--primary" disabled={busy || !body.trim()}>{busy ? 'Sending…' : action}</button>
		</div>
	{/if}
</form>

<style>
	form {
		display: grid;
		gap: 0.5rem;
	}
	textarea {
		field-sizing: content;
		max-height: 16rem;
		resize: none;
		font-family: var(--text);
		padding: 0.75rem 1rem;
		border-radius: 1.375rem;
		font-size: 1.0625rem;
		line-height: 1.5;
	}
	@supports not (field-sizing: content) {
		textarea {
			min-height: 4.5rem;
			resize: vertical;
		}
	}
	.actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
	}
	.actions span {
		margin-right: auto;
		font-size: 0.8125rem;
		color: var(--hint);
	}
</style>
