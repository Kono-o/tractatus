<script lang="ts">
	import Copy from '@lucide/svelte/icons/copy';
	import Download from '@lucide/svelte/icons/download';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { createRecoveryCode } from '$lib/api/mutations';
	import { saveFile } from '$lib/download';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Sheet from './Sheet.svelte';

	/** The only way back into an account without an email address. Shown once; the server keeps a hash. */
	let code = $state('');
	let busy = $state(false);
	let error = $state('');
	const replacing = social.hasRecoveryCode && social.ready;
	const close = () => (dialogs.recovery = false);

	async function create() {
		if (busy) return;
		busy = true;
		error = '';
		try {
			const result = await createRecoveryCode();
			if (!result.ok) throw new Error(result.message);
			code = result.code;
			social.hasRecoveryCode = true;
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(code);
			toasts.show('Code copied');
		} catch {
			toasts.error('Could not copy. Select the code and copy it by hand.');
		}
	}

	const download = () =>
		saveFile(
			`tractatus-recovery-${auth.username ?? 'code'}.txt`,
			`Tractatus recovery code\n\nUsername: ${auth.username ?? ''}\nCode: ${code}\n\nIt sets a new password once. Anyone who has it can take the account.\n`,
			'text/plain'
		).catch((e) => toasts.error(errorMessage(e)));
</script>

<Sheet title="Recovery code" onclose={close}>
	<div class="body">
		{#if code}
			<p>Write this down or put it in a password manager. It will not be shown again.</p>
			<output>{code}</output>
			<div class="row">
				<button type="button" class="btn" onclick={copy}><Copy size={15} />Copy</button>
				<button type="button" class="btn" onclick={download}><Download size={15} />Save as file</button>
			</div>
			<button type="button" class="btn btn--primary btn--block" onclick={close}>I have saved it</button>
		{:else}
			<p>There is no email on your account. If you forget your password, a recovery code is the only way back in.</p>
			{#if replacing}<p>Making a new code cancels the old one.</p>{/if}
			{#if error}<p class="alert" role="alert">{error}</p>{/if}
			<button type="button" class="btn btn--primary btn--block" data-autofocus disabled={busy} onclick={create}>{busy ? 'Working…' : 'Show my code'}</button>
			<button type="button" class="btn btn--quiet btn--block" onclick={close}>Not now</button>
		{/if}
	</div>
</Sheet>

<style>
	.body {
		display: grid;
		gap: 0.875rem;
	}
	p:not(.alert) {
		color: var(--muted);
	}
	output {
		/* Room for exactly four groups, so eight make two even lines. */
		padding: 1rem calc((100% - 21ch) / 2);
		border: 1px solid var(--rule);
		border-radius: 8px;
		background: var(--surf);
		font: 0.9375rem/1.7 var(--mono);
		text-align: center;
		user-select: all;
	}
	.row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
</style>
