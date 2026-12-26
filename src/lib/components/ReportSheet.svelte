<script lang="ts">
	import Flag from '@lucide/svelte/icons/flag';
	import { errorMessage } from '$lib/api/errors';
	import { reportContent } from '$lib/api/mutations';
	import type { ReportKind, ReportReason } from '$lib/api/schema';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Note from './Note.svelte';
	import Sheet from './Sheet.svelte';

	let { kind, id, what }: { kind: ReportKind; id: string; what: string } = $props();

	const REASONS: [ReportReason, string][] = [
		['spam', 'Spam or advertising'],
		['harassment', 'Harassment or bullying'],
		['hate', 'Hatred towards a group'],
		['sexual', 'Sexual content'],
		['illegal', 'Something illegal or dangerous'],
		['copyright', 'It copies someone else’s work'],
		['other', 'Something else']
	];
	let reason = $state<ReportReason | null>(null);
	let note = $state('');
	let busy = $state(false);
	let error = $state('');
	const close = () => (dialogs.report = null);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!reason || busy) return;
		busy = true;
		error = '';
		try {
			const result = await reportContent(kind, id, reason, note);
			if (!result.ok) throw new Error(result.message);
			close();
			toasts.show('Thank you. Someone will look at it.', { mark: 'flag' });
		} catch (e) {
			error = errorMessage(e);
			busy = false;
		}
	}
</script>

<Sheet title="Report" onclose={close}>
	<form onsubmit={submit}>
		<fieldset>
			<legend>What is wrong with {what}?</legend>
			{#each REASONS as [value, label] (value)}
				<label><input type="radio" name="reason" {value} bind:group={reason} />{label}</label>
			{/each}
		</fieldset>
		<label class="field">
			<span>Anything we should know? Optional</span>
			<textarea class="input" rows="2" maxlength="1000" bind:value={note}></textarea>
		</label>
		<Note of={error} />
		<button class="btn btn--primary btn--block" disabled={!reason || busy}><Flag size={15} />{busy ? 'Sending…' : 'Send report'}</button>
	</form>
</Sheet>

<style>
	form {
		display: grid;
		gap: 1rem;
	}
	legend {
		margin-bottom: 0.5rem;
		color: var(--muted);
	}
	fieldset label {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.75rem;
		margin-inline: -0.75rem;
		padding-inline: 0.75rem;
		border-radius: var(--radius);
		transition: background-color 0.15s;
	}
	fieldset label:hover {
		background: var(--surf);
	}
	fieldset input {
		appearance: none;
		width: 1.25rem;
		height: 1.25rem;
		border: 1.5px solid var(--feed-rule);
		border-radius: 50%;
		transition: border 0.25s var(--ease);
	}
	fieldset input:checked {
		border: 6px solid var(--accent);
	}
</style>
