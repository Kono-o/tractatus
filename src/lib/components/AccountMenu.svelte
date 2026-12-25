<script lang="ts">
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import ListIcon from '@lucide/svelte/icons/list';
	import LogOut from '@lucide/svelte/icons/log-out';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import Settings from '@lucide/svelte/icons/settings';
	import User from '@lucide/svelte/icons/user';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { profileHref } from '$lib/links';
	import Avatar from './Avatar.svelte';

	let menu = $state<HTMLElement>();

	const close = () => menu?.hidePopover();

	async function signOut() {
		close();
		await auth.signOut();
		toasts.show('Signed out');
		await goto('/');
	}
</script>

{#if auth.signedIn}
	<button type="button" class="trigger" popovertarget="account-menu" aria-label="Your account">
		{#if auth.profile}<Avatar of={auth.profile} size={30} eager />{:else}<User size={16} />{/if}
	</button>
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="action-menu" id="account-menu" popover bind:this={menu} onclick={(e) => (e.target as HTMLElement).closest('a') && close()}>
		{#if auth.username}
			<a class="who" href={profileHref(auth.username)} aria-current={page.url.pathname === profileHref(auth.username) ? 'page' : undefined}><b>{auth.username}</b><span>View profile</span></a>
		{/if}
		<a href="/write" aria-current={page.url.pathname === '/write' ? 'page' : undefined}><PenLine size={15} />Your essays{#if auth.profile?.draftCount}<small>{auth.profile.draftCount} in draft</small>{/if}</a>
		<a href="/lists" aria-current={page.url.pathname === '/lists' ? 'page' : undefined}><ListIcon size={15} />Your lists</a>
		<a href="/saved" aria-current={page.url.pathname === '/saved' ? 'page' : undefined}><Bookmark size={15} />Saved essays</a>
		<a href="/settings" aria-current={page.url.pathname === '/settings' ? 'page' : undefined}><Settings size={15} />Settings</a>
		<button type="button" onclick={signOut}><LogOut size={15} />Sign out</button>
	</div>
{:else}
	<button
		type="button"
		class="trigger empty"
		aria-label="Sign in"
		disabled={!auth.ready}
		onclick={() => (dialogs.signIn = { reason: '' })}><User size={16} /></button
	>
{/if}

<style>
	.trigger {
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: 6px;
		position: relative;
	}
	/* a 44px target around a 32px button */
	.trigger::after {
		content: '';
		position: absolute;
		inset: -6px;
	}
	.empty {
		border: 1px solid var(--rule);
		background: var(--surf);
	}
	[popover] {
		top: var(--menu-top);
		right: var(--edge);
		width: min(16rem, calc(100vw - 2 * var(--pad)));
	}
	[popover] > button {
		margin-top: 0.375rem;
		border-top: 1px solid var(--rule);
		color: var(--muted);
	}
	small {
		margin-left: auto;
		color: var(--hint);
	}
	[popover] > .who {
		display: grid;
		gap: 0;
		margin-bottom: 0.375rem;
		border-bottom: 1px solid var(--rule);
	}
	b {
		font-weight: 600;
		color: var(--ink);
	}
	.who span {
		font-size: 0.75rem;
		color: var(--hint);
	}
</style>
