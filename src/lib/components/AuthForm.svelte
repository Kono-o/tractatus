<script lang="ts">
	import { tick, untrack } from 'svelte';
	import ArrowBigUpDash from '@lucide/svelte/icons/arrow-big-up-dash';
	import Check from '@lucide/svelte/icons/check';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import { auth } from '$lib/api/auth.svelte';
	import { PASSWORD, USERNAME, normalizeUsername, passwordProblem, usernameProblem } from '$lib/api/credentials';
	import { errorMessage } from '$lib/api/errors';
	import { swap, unfold } from '$lib/motion';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { resume } from '$lib/unfinished';
	import CodeInput from './CodeInput.svelte';
	import Eye from './Eye.svelte';
	import Grow from './Grow.svelte';
	import { quiet } from '$lib/marble';
	import Marble from './Marble.svelte';
	import Note from './Note.svelte';

	/**
	 * Signing in, joining, and getting back in. With a `title` it is a page, and has the sheet of paper
	 * beside it where there is room; without one it is in a dialog, which has a title of its own.
	 */
	let { title, reason = '', join = false, ondone }: { title?: string; reason?: string; join?: boolean; ondone?: () => void } = $props();
	const id = $props.id();

	let mode = $state<'in' | 'up' | 'reset'>(untrack(() => join) ? 'up' : 'in');
	let code = $state('');
	let username = $state('');
	let password = $state('');
	let show = $state(false);
	let busy = $state(false);
	let error = $state('');
	/** On the password: open while it can be read. */
	let eye = $state<Eye>();
	/** On the paper: it looks on, and away from a password being typed. */
	let onlooker: Eye;
	let secret = $state(false);
	let capitals = $state(false);
	let availability = $state<'idle' | 'checking' | 'free' | 'taken'>('idle');

	const name = $derived(normalizeUsername(username));
	const nameProblem = $derived(mode === 'up' && name ? usernameProblem(username) : null);
	const missing = $derived(PASSWORD.min - [...password].length);
	function turnTo(next: typeof mode) {
		if (mode === 'reset' || next === 'reset') {
			password = '';
			code = '';
		}
		show = false;
		mode = next;
		error = '';
	}
	/** The password was right, and this account asks for a code as well. Also after a reload in between. */
	const asking = $derived(auth.pending !== null && mode !== 'reset');
	let digits = $state('');
	let wrong = $state(false);
	$effect(() => {
		if (digits) wrong = false;
	});

	$effect(() => {
		availability = 'idle';
		if (mode !== 'up' || !name || usernameProblem(name)) return;
		const wanted = name;
		let active = true;
		const timer = setTimeout(async () => {
			availability = 'checking';
			const free = await auth.availability(wanted);
			if (active && mode === 'up' && wanted === name) availability = free === null ? 'idle' : free ? 'free' : 'taken';
		}, 350);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		error = '';
		if (asking) return void (await enter());
		if (mode === 'up') error = usernameProblem(username) ?? passwordProblem(password) ?? '';
		else if (mode === 'reset') error = !name || !code.trim() ? 'Enter your username and recovery code.' : (passwordProblem(password) ?? '');
		else if (!name || !password) error = 'Enter your username and password.';
		if (error) return;
		busy = true;
		try {
			if (mode === 'up') await auth.signUp(username, password);
			else if (mode === 'reset') await auth.resetPassword(username, code, password);
			else {
				await auth.signIn(username, password);
				if (auth.pending) return void (password = '');
				void resume();
			}
			// The code is spent, or never existed. Either way this is the moment to keep a new one.
			if (mode === 'up') dialogs.welcome = 'new';
			else if (mode === 'reset') dialogs.recovery = true;
			if (mode === 'reset') {
				code = '';
				toasts.show('Password changed', { mark: 'key' });
			}
			password = '';
			ondone?.();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
		if (error) await shy();
	}
	/** Once it has stopped reading, or it would not be heard. */
	async function shy() {
		await tick();
		for (const one of [eye, onlooker]) one?.react('alarmed');
	}

	async function enter() {
		if (busy || digits.length < 6) return;
		busy = true;
		error = '';
		try {
			await auth.enterCode(digits);
			void resume();
			ondone?.();
		} catch (e) {
			error = errorMessage(e);
			wrong = true;
		} finally {
			digits = '';
			busy = false;
		}
		if (error) await shy();
	}
	/** Whoever it was, it was not them. */
	const other = () => auth.signOut().catch(() => {}).finally(() => ((username = ''), turnTo('in')));
</script>

<div class={['auth', { page: title }]}>
	<div class="paper">
		<Marble seed={title ?? 'Tractatus'} dye={quiet(title ?? 'Tractatus')} />
		<div class="onlooker">
			<span><Eye bind:this={onlooker} open={secret && !show ? 0 : 1} from={0} mood={busy ? 'reading' : 'still'} lively size={title ? 132 : 84} stroke={1.35} /></span>
			{#if name}
				<div class="who" transition:unfold>
					<b style:--long={name.length + 1}>@{name}</b>
				</div>
			{/if}
		</div>
	</div>

	<div class="side"><Grow><div class="parts">
		{#if title || reason || asking || mode === 'reset'}
			<div class="head">
				{#if title}<h1>{mode === 'reset' ? 'A new password' : asking ? 'Your code' : title}</h1>{/if}
				<p>{mode === 'reset' ? 'With the recovery code you saved. It works once, signs you out everywhere else and turns off two-factor authentication.' : asking ? 'Open your authenticator app and enter the 6 digits it shows for Tractatus.' : reason}</p>
			</div>
		{/if}
		{#if mode !== 'reset' && !asking}
			<div class="segments" role="tablist" aria-label="Account" style:--at={mode === 'in' ? 0 : 1} style:--of={2}>
				<button type="button" role="tab" disabled={busy} aria-selected={mode === 'in'} onclick={() => turnTo('in')}>Sign in</button>
				<button type="button" role="tab" disabled={busy} aria-selected={mode === 'up'} onclick={() => turnTo('up')}>Create account</button>
			</div>
		{/if}
		<form onsubmit={submit} novalidate>
			{#if asking}
			<div class="field" in:swap>
				<label class="label" for="{id}-digits">Code</label>
				<CodeInput id="{id}-digits" bind:code={digits} {wrong} disabled={busy} focus oncomplete={() => void enter()} />
			</div>
			<Note of={error} />
			<button class="btn btn--primary btn--block" disabled={busy || digits.length < 6}>{#if busy}<Eye open={1} from={0} mood="reading" size={18} />{/if}Sign in</button>
			<div class="ways">
				<button type="button" class="after" disabled={busy} onclick={() => turnTo('reset')}>Lost your authenticator?</button>
				<button type="button" class="after" disabled={busy} onclick={other}>Use another account</button>
			</div>
			{:else}
			<div class="field">
				<label class="label" for="{id}-name">Username</label>
				<div class="handle">
					<i aria-hidden="true">@</i>
					<input
						id="{id}-name"
						class="input"
						data-autofocus
						name="username"
						readonly={busy}
						autocomplete="username"
						autocapitalize="none"
						spellcheck="false"
						enterkeyhint="next"
						maxlength={USERNAME.max + 1}
						aria-invalid={Boolean(nameProblem) || availability === 'taken'}
						aria-describedby="{id}-name-help"
						bind:value={() => username, (typed) => (username = typed.replace(/^\s*@+/, ''))}
					/>
				</div>
				<div id="{id}-name-help">
					{#if nameProblem}<p class="help help--error"><CircleAlert size={14} />{nameProblem}</p>
					{:else if availability === 'taken'}<p class="help help--error"><CircleAlert size={14} />@{name} is not available.</p>
					{:else if availability === 'free'}<p class="help help--ok"><CircleCheck size={14} />@{name} is yours if you want it.</p>
					{:else if availability === 'checking'}<p class="help"><Eye open={1} from={0} mood="searching" size={14} />Looking whether it is free</p>
					{:else if mode === 'up'}<p class="help">Letters, numbers, hyphens. It becomes your address.</p>{/if}
				</div>
			</div>
			{#if mode === 'reset'}
				<div class="field" in:swap>
					<label class="label" for="{id}-code">Recovery code</label>
					<input readonly={busy} id="{id}-code" class="input code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="next" placeholder="T000-0000-…" bind:value={code} />
				</div>
			{/if}
			<div class="field">
				<label class="label" for="{id}-password">{mode === 'reset' ? 'New password' : 'Password'}</label>
				<div class="secret">
					<input
						id="{id}-password"
						class="input"
						name="password"
						readonly={busy}
						type={show ? 'text' : 'password'}
						autocomplete={mode === 'in' ? 'current-password' : 'new-password'}
						enterkeyhint="go"
						maxlength={PASSWORD.max}
						aria-describedby="{id}-password-help"
						onfocus={() => (secret = true)}
						onblur={() => ((secret = false), (capitals = false))}
						onkeyup={(e) => (capitals = e.getModifierState?.('CapsLock') ?? false)}
						bind:value={password}
					/>
					<button type="button" aria-pressed={show} aria-label="Show password" title={show ? 'Hide' : 'Show'} onclick={() => (show = !show)}><Eye bind:this={eye} open={show ? 1 : 0} size={21} /></button>
				</div>
				<div id="{id}-password-help">
					{#if capitals}<p class="help"><ArrowBigUpDash size={15} />Caps Lock is on.</p>
					{:else if mode !== 'in' && missing <= 0 && passwordProblem(password)}<p class="help">{passwordProblem(password)}</p>
					{:else if mode !== 'in' && missing <= 0}<p class="help help--ok"><CircleCheck size={14} />Long enough.</p>
					{:else if mode !== 'in'}<p class="help">{password ? `${missing} more to go.` : `At least ${PASSWORD.min} characters.`}</p>{/if}
				</div>
			</div>
			<Note of={error} />
			<button class="btn btn--primary btn--block" disabled={busy || availability === 'taken'}>
				{#if busy}<Eye open={1} from={0} mood="reading" size={18} />{:else if availability === 'free'}<Check size={16} />{/if}
				{mode === 'up' ? 'Create account' : mode === 'reset' ? 'Set new password' : 'Sign in'}
			</button>
			{#if mode === 'up'}
				<p class="help after">By joining you accept the <a class="link" href="/terms" onclick={ondone}>terms</a> and <a class="link" href="/privacy" onclick={ondone}>privacy notice</a>.</p>
			{:else}
				<button type="button" class="after" disabled={busy} onclick={() => turnTo(mode === 'in' ? 'reset' : 'in')}>{mode === 'in' ? 'Forgot your password?' : 'Back to signing in'}</button>
			{/if}
			{/if}
		</form>
	</div></Grow></div>
</div>

<style>
	.auth {
		container-type: inline-size;
	}
	.paper {
		position: relative;
		height: 8.25rem;
		margin-bottom: 1.25rem;
		border-radius: 1.375rem;
		overflow: hidden;
		isolation: isolate;
		color: #fff;
	}
	/* Some of these papers are pale, and what lies on them is white. */
	.paper::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 1;
		border-radius: inherit;
		background: radial-gradient(90% 90% at 50% 55%, rgb(0 0 0 / 0.3), rgb(0 0 0 / 0.06) 75%);
		pointer-events: none;
	}
	.onlooker {
		position: absolute;
		inset: 0;
		z-index: 2;
		display: grid;
		align-content: center;
		justify-items: center;
	}
	.onlooker span {
		display: grid;
		/* The drawing leaves room above and below the lids. */
		margin-block: -1.25rem;
	}
	.onlooker :global(svg) {
		width: auto;
		height: 5.5rem;
	}
	.who {
		max-width: 100%;
		padding-inline: 1rem;
	}
	.who b {
		display: block;
		padding-top: 0.625rem;
		font: 400 min(1.375rem, calc(150cqi / var(--long))) / 1.3 var(--title);
		letter-spacing: -0.02em;
		white-space: nowrap;
	}
	.parts,
	form {
		display: grid;
		gap: 1.125rem;
	}
	.head p {
		color: var(--muted);
		text-wrap: pretty;
	}
	h1 {
		margin-bottom: 0.375rem;
		font-size: 2rem;
		font-weight: 380;
		letter-spacing: -0.028em;
		line-height: 1.05;
	}
	.input {
		min-height: 3rem;
		border-radius: 0.875rem;
	}
	.btn {
		min-height: 3rem;
	}
	.code {
		font-family: var(--mono);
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
		width: 3rem;
		color: var(--hint);
		transition: color 0.2s;
	}
	.secret button:hover {
		color: var(--ink);
	}
	.after {
		justify-self: center;
		min-height: 2rem;
		margin: 0;
		text-align: center;
	}
	.ways {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		column-gap: 1.5rem;
	}
	button.after {
		font-size: 0.875rem;
		color: var(--hint);
	}
	button.after:hover {
		color: var(--ink);
	}

	/* Beside each other, as on the cards that links to us are shown with. */
	@media (min-width: 860px) {
		.page {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr);
			gap: clamp(2.5rem, 6vw, 5rem);
			align-items: center;
		}
		.page .paper {
			order: 1;
			height: min(35rem, calc(100dvh - 10rem));
			margin: 0;
			border-radius: 2rem;
		}
		.page .side {
			max-width: 23rem;
			width: 100%;
			justify-self: center;
		}
		.page .onlooker span {
			margin-block: -2rem;
		}
		.page .onlooker :global(svg) {
			height: 11.5rem;
		}
		.page .who b {
			padding-top: 1rem;
			font-size: min(2.75rem, calc(40cqi / var(--long)));
		}
		.page h1 {
			font-size: 2.625rem;
		}
		.page .parts {
			gap: 1.375rem;
		}
	}
	/* With the keyboard up there is only room for what is being filled in. */
	@media (max-height: 27rem) and (max-width: 859px) {
		.paper {
			display: none;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.page .paper {
			animation: unroll 0.8s var(--ease) backwards;
		}
		.page .side {
			animation: rise-in 0.55s 0.12s var(--ease) backwards;
		}
	}
	@keyframes unroll {
		from {
			opacity: 0;
			transform: scale(0.965);
		}
	}
</style>
