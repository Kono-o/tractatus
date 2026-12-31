<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import { untrack } from 'svelte';
	import Check from '@lucide/svelte/icons/check';
	import Copy from '@lucide/svelte/icons/copy';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { swap } from '$lib/motion';
	import { otpauth, qr } from '$lib/qr';
	import { sessions } from '$lib/stores/sessions.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import CodeInput from './CodeInput.svelte';
	import Note from './Note.svelte';
	import RecoveryCode from './RecoveryCode.svelte';
	import Sheet from './Sheet.svelte';

	/** Turns two-factor authentication on, or off again. */
	let { onclose }: { onclose: () => void } = $props();
	const id = $props.id();
	const off = untrack(() => auth.twoFactor);

	/** Without a recovery code a lost phone would be a lost account, so that comes first. */
	let step = $state<'recovery' | 'app'>(untrack(() => !off && !social.hasRecoveryCode) ? 'recovery' : 'app');
	let recovery = $state('');
	let made = $state.raw<{ id: string; secret: string } | null>(null);
	let code = $state('');
	let busy = $state(false);
	let error = $state('');
	/** The last code was not it. Until another is typed. */
	let wrong = $state(false);
	let failed = $state('');

	const uri = $derived(made ? otpauth(auth.username ?? '', made.secret) : '');
	const picture = $derived(uri ? qr(uri) : null);

	async function begin() {
		failed = '';
		try {
			made = await auth.beginTwoFactor();
		} catch (e) {
			failed = errorMessage(e);
		}
	}
	$effect(() => {
		if (step === 'app' && !off) untrack(() => void begin());
	});
	$effect(() => {
		if (code) wrong = false;
	});

	async function send(event?: SubmitEvent) {
		event?.preventDefault();
		if (busy || code.length < 6) return;
		busy = true;
		error = '';
		try {
			if (off) await auth.stopTwoFactor(code);
			else await auth.finishTwoFactor(made!.id, code);
			buzz('done');
			void sessions.load(auth.userId);
			toasts.show(off ? 'Two-factor authentication is off' : 'Two-factor authentication is on', { mark: 'key' });
			onclose();
		} catch (e) {
			error = errorMessage(e);
			code = '';
			wrong = true;
		} finally {
			busy = false;
		}
	}

	let copied = $state(false);
	async function copy() {
		try {
			await copyText(made!.secret);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			toasts.error('Could not copy. Select the key and copy it by hand.');
		}
	}
</script>

<Sheet title={off ? 'Turn off two-factor' : step === 'recovery' ? 'First, a recovery code' : 'Two-factor authentication'} {onclose}>
	{#if step === 'recovery'}
		<div class="parts">
			<p>You will need it if you lose your phone.</p>
			<RecoveryCode bind:code={recovery} />
		</div>
	{:else if off}
		<form id="{id}-form" class="parts" onsubmit={send}>
			<p>Signing in will only ask for your password again.</p>
			<label class="label" for="{id}-code">Code from your authenticator app</label>
			<CodeInput id="{id}-code" bind:code {wrong} disabled={busy} />
			<Note of={error} />
		</form>
	{:else if failed}
		<Note of={failed}><button type="button" class="link" onclick={begin}>Try again</button></Note>
	{:else}
		<form id="{id}-form" class="parts" onsubmit={send} in:swap>
			<p>Scan this with an authenticator app, such as Authy, Google Authenticator or 1Password. From then on, signing in asks for a code from it as well as your password.</p>
			<div class="paper">
				{#if picture}<svg viewBox="0 0 {picture.size} {picture.size}" role="img" aria-label="QR code for your authenticator app" in:swap><path d={picture.path} fill-rule="evenodd" /></svg>{/if}
			</div>
			<a class="btn here" href={uri || undefined}><ExternalLink size={15} />Open it on this phone</a>
			<div class="key">
				<span>Or type in this key</span>
				<code>{made?.secret.match(/.{1,4}/g)?.join(' ') ?? ''}</code>
				<button type="button" class="iconbtn" aria-label="Copy the key" title="Copy" disabled={!made} onclick={copy}>{#if copied}<Check size={16} />{:else}<Copy size={16} />{/if}</button>
			</div>
			<label class="label" for="{id}-code">The code it shows now</label>
			<CodeInput id="{id}-code" bind:code {wrong} disabled={busy || !made} oncomplete={() => void send()} />
			<Note of={error} />
			<p class="help">Your other devices will be signed out.</p>
		</form>
	{/if}
	{#snippet footer()}
		{#if step === 'recovery'}
			<button type="button" class="btn btn--quiet" onclick={onclose}>Cancel</button>
			<button type="button" class="btn btn--primary" disabled={!recovery} onclick={() => (step = 'app')}>I have saved it</button>
		{:else}
			<button type="button" class="btn btn--quiet" onclick={onclose}>Cancel</button>
			<button type="submit" form="{id}-form" class={['btn', off ? 'btn--danger' : 'btn--primary']} disabled={busy || code.length < 6}>{busy ? 'Checking…' : off ? 'Turn off' : 'Turn on'}</button>
		{/if}
	{/snippet}
</Sheet>

<style>
	.parts {
		display: grid;
		gap: 1rem;
	}
	p {
		color: var(--muted);
		text-wrap: pretty;
	}
	.label {
		margin-bottom: -0.5rem;
	}
	/* White in every theme, as not all cameras can read it the other way round. */
	.paper {
		justify-self: center;
		width: min(100%, 13.5rem);
		aspect-ratio: 1;
		padding: 1.125rem;
		border-radius: 1.375rem;
		background: #fff;
		color: #000;
	}
	svg {
		display: block;
		width: 100%;
	}
	path {
		fill: currentColor;
	}
	.here {
		display: none;
	}
	/* Nobody can point a phone at itself. */
	@media (pointer: coarse) {
		.here {
			display: inline-flex;
			justify-self: center;
		}
	}
	.key {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		column-gap: 0.5rem;
		padding: 0.625rem 0.5rem 0.625rem 1rem;
		border-radius: 1rem;
		background: var(--btn);
	}
	.key span {
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.key code {
		grid-row: 2;
		padding: 0;
		background: none;
		font: 0.8125rem/1.5 var(--mono);
		user-select: all;
		overflow-wrap: anywhere;
	}
	.key button {
		grid-area: 1 / 2 / 3;
	}
</style>
