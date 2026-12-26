<script lang="ts">
	import { untrack } from 'svelte';
	import Check from '@lucide/svelte/icons/check';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import { auth } from '$lib/api/auth.svelte';
	import { PASSWORD, USERNAME, normalizeUsername, passwordProblem, usernameProblem } from '$lib/api/credentials';
	import { errorMessage } from '$lib/api/errors';
	import { swap } from '$lib/motion';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Eye from './Eye.svelte';
	import Note from './Note.svelte';

	let { reason = '', join = false, ondone }: { reason?: string; join?: boolean; ondone?: () => void } = $props();

	let mode = $state<'in' | 'up' | 'reset'>(untrack(() => join) ? 'up' : 'in');
	let code = $state('');
	let username = $state('');
	let password = $state('');
	let show = $state(false);
	let busy = $state(false);
	let error = $state('');
	/** On the password: open while it can be read. */
	let eye: Eye;
	let availability = $state<'idle' | 'checking' | 'free' | 'taken'>('idle');

	const name = $derived(normalizeUsername(username));
	const nameProblem = $derived(mode === 'up' && name ? usernameProblem(username) : null);

	$effect(() => {
		availability = 'idle';
		if (mode !== 'up' || !name || usernameProblem(name)) return;
		const wanted = name;
		const timer = setTimeout(async () => {
			availability = 'checking';
			const free = await auth.availability(wanted);
			if (wanted === name) availability = free === null ? 'idle' : free ? 'free' : 'taken';
		}, 350);
		return () => clearTimeout(timer);
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		error = '';
		if (mode === 'up') error = usernameProblem(username) ?? passwordProblem(password) ?? '';
		else if (mode === 'reset') error = !name || !code.trim() ? 'Enter your username and recovery code.' : (passwordProblem(password) ?? '');
		else if (!name || !password) error = 'Enter your username and password.';
		if (error) return;
		busy = true;
		try {
			if (mode === 'up') await auth.signUp(username, password);
			else if (mode === 'reset') await auth.resetPassword(username, code, password);
			else await auth.signIn(username, password);
			// The code is spent, or never existed. Either way this is the moment to keep a new one.
			if (mode === 'up') dialogs.welcome = true;
			else if (mode === 'reset') dialogs.recovery = true;
			if (mode === 'reset') toasts.show('Password changed', { mark: 'key' });
			password = '';
			ondone?.();
		} catch (e) {
			error = errorMessage(e);
			eye.react('alarmed');
		} finally {
			busy = false;
		}
	}
</script>

<div class="auth">
	{#if reason}<p class="reason">{reason}</p>{/if}
	{#if mode === 'reset'}
		<p class="reason">Use the recovery code you saved to set a new password. It works once, and signs you out everywhere else.</p>
	{:else}
	<div class="segments" role="tablist" aria-label="Account" style:--at={mode === 'in' ? 0 : 1} style:--of={2}>
		<button type="button" role="tab" aria-selected={mode === 'in'} onclick={() => ((mode = 'in'), (error = ''))}>Sign in</button>
		<button type="button" role="tab" aria-selected={mode === 'up'} onclick={() => ((mode = 'up'), (error = ''))}>Create account</button>
	</div>
	{/if}
	<form onsubmit={submit} novalidate>
		<label class="field">
			<span>Username</span>
			<input
				class="input"
				data-autofocus
				name="username"
				autocomplete="username"
				autocapitalize="none"
				spellcheck="false"
				maxlength={USERNAME.max + 1}
				aria-invalid={Boolean(nameProblem) || availability === 'taken'}
				bind:value={username}
			/>
			{#if nameProblem}<p class="help help--error"><CircleAlert size={14} />{nameProblem}</p>
			{:else if availability === 'taken'}<p class="help help--error"><CircleAlert size={14} />@{name} is not available.</p>
			{:else if availability === 'free'}<p class="help help--ok"><CircleCheck size={14} />@{name} is yours if you want it.</p>
			{:else if availability === 'checking'}<p class="help"><Eye open={1} from={0} mood="searching" size={14} />Looking whether it is free</p>
			{:else if mode === 'up'}<p class="help">Letters, numbers, hyphens. It becomes your address.</p>{/if}
		</label>
		{#if mode === 'reset'}
			<label class="field" in:swap>
				<span>Recovery code</span>
				<input class="input code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="T000-0000-…" bind:value={code} />
			</label>
		{/if}
		<div class="field">
			<label class="label" for="auth-password">{mode === 'reset' ? 'New password' : 'Password'}</label>
			<div class="secret">
				<input
					id="auth-password"
					class="input"
					name="password"
					type={show ? 'text' : 'password'}
					autocomplete={mode === 'in' ? 'current-password' : 'new-password'}
					maxlength={PASSWORD.max}
					bind:value={password}
				/>
				<button type="button" aria-pressed={show} aria-label="Show password" title={show ? 'Hide' : 'Show'} onclick={() => (show = !show)}><Eye bind:this={eye} open={show ? 1 : 0} size={21} /></button>
			</div>
			{#if mode !== 'in'}
				<p class="help">At least {PASSWORD.min} characters.</p>
			{/if}
		</div>
		<Note of={error} />
		<button class="btn btn--primary btn--block" disabled={busy || availability === 'taken'}>
			{#if busy}<Eye open={1} from={0} mood="reading" size={18} />{:else if availability === 'free'}<Check size={16} />{/if}
			{mode === 'up' ? 'Create account' : mode === 'reset' ? 'Set new password' : 'Sign in'}
		</button>
		{#if mode === 'up'}
			<p class="help agree">By joining you accept the <a class="link" href="/terms" onclick={ondone}>terms</a> and <a class="link" href="/privacy" onclick={ondone}>privacy notice</a>.</p>
		{:else}
			<button type="button" class="switch" onclick={() => ((mode = mode === 'in' ? 'reset' : 'in'), (error = ''), (password = ''))}>{mode === 'in' ? 'Forgot your password?' : 'Back to signing in'}</button>
		{/if}
	</form>
</div>

<style>
	.auth,
	form {
		display: grid;
		gap: 1.125rem;
	}
	.secret button:hover {
		color: var(--ink);
	}
	.btn {
		min-height: 2.875rem;
	}
	.reason {
		color: var(--muted);
	}
	.code {
		font-family: var(--mono);
	}
	.agree {
		margin: 0;
		text-align: center;
	}
	.switch {
		justify-self: center;
		min-height: 2rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.switch:hover {
		color: var(--ink);
	}
	.secret {
		position: relative;
	}
	.secret input {
		padding-right: 3.5rem;
	}
	.secret button {
		position: absolute;
		inset: 0 0 0 auto;
		display: grid;
		place-items: center;
		width: 2.875rem;
		color: var(--hint);
		transition: color 0.2s;
	}
</style>
