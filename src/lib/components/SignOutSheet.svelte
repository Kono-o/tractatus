<script lang="ts">
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import AppWindow from '@lucide/svelte/icons/app-window';
	import Check from '@lucide/svelte/icons/check';
	import Globe from '@lucide/svelte/icons/globe';
	import LogOut from '@lucide/svelte/icons/log-out';
	import MonitorSmartphone from '@lucide/svelte/icons/monitor-smartphone';
	import Smartphone from '@lucide/svelte/icons/smartphone';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { auth, type SignOutFrom } from '$lib/api/auth.svelte';
	import { hasPassword } from '$lib/api/credentials';
	import { errorMessage } from '$lib/api/errors';
	import { device } from '$lib/device';
	import { keptCopies } from '$lib/editor/copies';
	import { swap, unfold } from '$lib/motion';
	import { isNativeApp } from '$lib/native';
	import { net } from '$lib/offline/net.svelte';
	import { unsentChats } from '$lib/offline/unsent';
	import { hasReviewDrafts } from '$lib/review-draft';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { sessions } from '$lib/stores/sessions.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import Banner from './Banner.svelte';
	import Eye from './Eye.svelte';
	import Note from './Note.svelte';
	import Sheet from './Sheet.svelte';

	const id = $props.id();
	/** The way out: who is leaving, from where, and what they should know before they do. */
	const app = isNativeApp();
	const PLACES = [
		['here', app ? Smartphone : AppWindow, 'sky', app ? 'This phone' : 'This browser'],
		['others', MonitorSmartphone, 'aqua', 'Everywhere else'],
		['everywhere', Globe, 'indigo', 'Everywhere']
	] as const;
	const ACTIONS: Record<SignOutFrom, string> = { here: 'Sign out', others: 'Sign out the others', everywhere: 'Sign out everywhere' };
	const NEWS: Record<SignOutFrom, string> = { here: 'Signed out', others: 'Signed out everywhere else', everywhere: 'Signed out everywhere' };

	let picked = $state<SignOutFrom>('here');
	let busy = $state(false);
	let error = $state('');
	/** Whether there is anything to choose from. When that cannot be found out, there may be. */
	const elsewhere = $derived(sessions.others ? sessions.others.length > 0 : Boolean(sessions.error));
	const where = $derived(elsewhere ? picked : 'here');
	const leaving = $derived(where !== 'others');
	const names = $derived.by(() => {
		const [first, ...more] = sessions.others ?? [];
		if (!first) return 'Every other browser and phone.';
		const { name } = device(first.agent);
		return more.length === 1 && device(more[0].agent).name !== name ? `${name}, ${device(more[0].agent).name}` : more.length ? `${name} and ${more.length} more` : name;
	});
	const lines = $derived<Record<SignOutFrom, string>>({ here: 'Everywhere else you stay signed in.', others: names, everywhere: 'This one now, the rest within the hour.' });
	onMount(() => void sessions.load(auth.userId));
	/** Nothing but a password they remember would bring them back. */
	const stranded = $derived(leaving && social.ready && !social.hasRecoveryCode);
	const unsaved = $derived(leaving && auth.userId !== null && (keptCopies(auth.userId).length > 0 || hasReviewDrafts(auth.userId)));
	/** Done without a connection, and gone with the session. */
	const unsent = $derived(leaving && auth.userId !== null && (net.waiting.length > 0 || unsentChats(auth.userId).length > 0));

	const close = () => (dialogs.signOut = false);

	async function go(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		const from = where;
		const reader = auth.userId;
		busy = true;
		error = '';
		try {
			if (leaving) {
				// A dirty editor cancels this navigation. Its Leave button starts a separate
				// navigation, which must never authorize the cancelled sign-out.
				const animation = new Promise((done) => setTimeout(done, prefersReducedMotion.current ? 0 : 420));
				await goto('/');
				if (page.url.pathname !== '/') return;
				await animation;
				if (page.url.pathname !== '/') return;
			}
			if (!dialogs.signOut || !reader || reader !== auth.userId) return;
			await auth.signOut(from);
			if (from === 'others') void sessions.load(auth.userId);
			close();
			buzz('tap');
			toasts.show(NEWS[from], { mark: 'out', action: leaving ? { label: 'Sign in', run: () => void (dialogs.signIn = { reason: '' }) } : undefined });
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<Sheet title="Sign out?" onclose={close}>
	<form id="{id}-form" onsubmit={go}>
		<div class="paper">
			{#if auth.profile}<Banner of={auth.profile} from="50% 50%" />{/if}
			<div class="who">
				<Eye open={busy && leaving ? 0 : 1} size={72} stroke={1.4} lively greet="blink" />
				<b>@{auth.username}</b>
			</div>
		</div>
		{#if elsewhere}
			<fieldset disabled={busy} transition:unfold>
				<legend class="sr-only">From where</legend>
				{#each PLACES as [value, Icon, hue, name] (value)}
					<label data-hue={hue}>
						<input class="sr-only" type="radio" name="where" {value} bind:group={picked} onchange={() => ((error = ''), buzz('tick'))} />
						<span class="tile"><Icon size={18} strokeWidth={1.75} /></span>
						<span class="words">{name}<small>{lines[value]}</small></span>
						<i aria-hidden="true"><Check size={13} strokeWidth={3} /></i>
					</label>
				{/each}
			</fieldset>
		{:else if sessions.all}<p in:fade={{ duration: 200 }}>Come back any time with your name and your password.</p>{/if}
		<Note tone="warn" of={stranded && (hasPassword(auth.user) ? 'You have no recovery code. If you forget your password, there is no way back in.' : 'You have no password and no recovery code, so there would be no way back in.')}>
			<button type="button" class="link" onclick={() => (dialogs.recovery = true)}>Get a code first</button>
		</Note>
		<Note tone="warn" of={unsent && 'Something you did offline has not been sent yet. Signing out here loses it.'} />
		<Note tone="info" of={unsaved && 'Something you wrote is not in your account yet. It stays on this device until you sign in again.'} />
		<Note of={error} />
	</form>
	{#snippet footer()}
		<button type="button" class="btn btn--quiet" onclick={close}>Cancel</button>
		<button type="submit" form="{id}-form" class="btn btn--primary" disabled={busy}>
			{#if busy}<Eye open={1} from={0} mood="reading" size={16} />{:else}<LogOut size={15} />{/if}{#key where}<span in:swap={{ duration: 220, y: 5 }}>{busy ? 'Signing out…' : ACTIONS[where]}</span>{/key}
		</button>
	{/snippet}
</Sheet>

<style>
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.75rem;
	}
	/* The sheet they signed in on, in their colours now. */
	.paper {
		position: relative;
		height: 7.5rem;
		border-radius: 1.375rem;
		overflow: hidden;
		isolation: isolate;
		color: #fff;
	}
	.paper::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: radial-gradient(90% 90% at 50% 55%, rgb(0 0 0 / 0.42), rgb(0 0 0 / 0.1) 80%);
	}
	.who {
		position: absolute;
		inset: 0;
		z-index: 1;
		display: grid;
		align-content: center;
		justify-items: center;
		padding-inline: 1rem;
	}
	/* The drawing leaves room above and below the lids. */
	.who > :global(svg) {
		margin-block: -0.75rem -0.625rem;
	}
	b {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		font: 400 1.25rem/1.3 var(--title);
		letter-spacing: -0.02em;
	}
	p {
		color: var(--muted);
		text-align: center;
	}
	fieldset {
		display: grid;
		gap: 0.125rem;
		margin-inline: -0.5rem;
	}
	label {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		min-height: 3.5rem;
		padding: 0.4375rem 0.875rem 0.4375rem 0.5rem;
		border-radius: 1rem;
		cursor: pointer;
		transition: background-color 0.2s, scale 0.3s var(--spring);
	}
	label:active {
		scale: 0.985;
	}
	label:has(:checked) {
		background: var(--surf);
	}
	label:has(:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	@media (hover: hover) {
		label:hover {
			background: var(--surf);
		}
	}
	.tile {
		width: 2.5rem;
		height: 2.5rem;
	}
	:checked + .tile {
		background: var(--hue);
		color: var(--bg);
	}
	.words {
		flex: 1;
		min-width: 0;
		font: 500 1rem/1.25 var(--ui);
	}
	small {
		display: block;
		font: 400 0.8125rem/1.35 var(--ui);
		color: var(--hint);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	i {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.375rem;
		height: 1.375rem;
		border-radius: 50%;
		background: var(--accent);
		color: var(--bg);
		scale: 0;
		opacity: 0;
		transition: scale 0.35s var(--spring), opacity 0.15s;
	}
	:checked ~ i {
		scale: 1;
		opacity: 1;
	}
	.link {
		white-space: nowrap;
	}
</style>
