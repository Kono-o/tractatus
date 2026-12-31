<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import Check from '@lucide/svelte/icons/check';
	import Copy from '@lucide/svelte/icons/copy';
	import Download from '@lucide/svelte/icons/download';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { createRecoveryCode } from '$lib/api/mutations';
	import { saveFile } from '$lib/download';
	import { swap } from '$lib/motion';
	import { social } from '$lib/stores/social.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Note from './Note.svelte';

	/** The only way back into an account without an email address. Shown once; the server keeps a hash. */
	let { code = $bindable('') }: { code?: string } = $props();
	let busy = $state(false);
	let error = $state('');
	const replacing = social.hasRecoveryCode && social.ready;

	async function create() {
		if (busy) return;
		const reader = auth.userId;
		const finish = social.changingPreference('hasRecoveryCode');
		busy = true;
		error = '';
		try {
			const result = await createRecoveryCode();
			if (reader !== auth.userId) return;
			if (!result.ok) throw new Error(result.message);
			code = result.code;
			social.hasRecoveryCode = true;
		} catch (e) {
			error = errorMessage(e);
		} finally {
			finish();
			busy = false;
		}
	}

	let copied = $state(false);
	async function copy() {
		try {
			await copyText(code);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			toasts.error('Could not copy. Select the code and copy it by hand.');
		}
	}

	const download = () =>
		saveFile(
			`tractatus-recovery-${auth.username ?? 'code'}.txt`,
			`Tractatus recovery code\n\nUsername: @${auth.username ?? ''}\nCode: ${code}\n\nIt sets a new password once. Anyone who has it can take the account.\n`,
			'text/plain'
		).catch((e) => toasts.error(errorMessage(e)));
</script>

<div class="recovery">
	{#if code}
		<div in:swap>
			<output>{#each code.split(/(?<=-)/) as part, i (i)}<span style:--i={i}>{part}</span>{/each}</output>
			<div class="row">
				<button type="button" class="btn" onclick={copy}>{#if copied}<Check size={15} />Copied{:else}<Copy size={15} />Copy{/if}</button>
				<button type="button" class="btn" onclick={download}><Download size={15} />Save as file</button>
			</div>
			<Note tone="warn" of="Keep it in a password manager or write it down. It will not be shown again." />
		</div>
	{:else}
		<p>There is no email on your account. If you forget your password, a recovery code is the only way back in.{replacing ? ' Making a new one cancels the old one.' : ''}</p>
		<Note of={error} />
		<button type="button" class="btn" disabled={busy} onclick={create}><KeyRound size={16} />{busy ? 'Working…' : 'Show my code'}</button>
	{/if}
</div>

<style>
	.recovery,
	.recovery > div {
		display: grid;
		gap: 1rem;
	}
	p {
		color: var(--muted);
	}
	output {
		/* Room for exactly four groups, so eight make two even lines. */
		padding: 1.25rem calc((100% - 21ch) / 2);
		border-radius: 1rem;
		background: var(--sage-tint);
		font: 0.9375rem/1.8 var(--mono);
		text-align: center;
		user-select: all;
	}
	/* It comes to light a few letters at a time. */
	@media (prefers-reduced-motion: no-preference) {
		output span {
			animation: clear 0.7s calc(var(--i) * 90ms) var(--ease) backwards;
		}
	}
	@keyframes clear {
		from { opacity: 0; filter: blur(8px); }
	}
	.row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
</style>
