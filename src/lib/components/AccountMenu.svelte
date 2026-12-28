<script lang="ts">
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import ChartNoAxesColumn from '@lucide/svelte/icons/chart-no-axes-column';
	import Info from '@lucide/svelte/icons/info';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Settings from '@lucide/svelte/icons/settings';
	import Play from '@lucide/svelte/icons/play';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import User from '@lucide/svelte/icons/user';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { yearly } from '$lib/stores/yearly.svelte';
	import { profileHref, yearHref } from '$lib/links';
	import Avatar from './Avatar.svelte';
	import Banner from './Banner.svelte';

	let menu = $state<HTMLElement>();

	const close = () => menu?.hidePopover?.();
	/** One goes down as the other comes up. */
	const turn = (_: Element) => ({ duration: prefersReducedMotion.current ? 0 : 420, easing: cubicOut, css: (t: number, u: number) => `opacity:${t};transform:translateY(${u * 12}px) rotate(${u * -80}deg)` });

	function signOut() {
		close();
		dialogs.signOut = true;
	}
</script>

{#if auth.signedIn}
	<button type="button" class={['trigger', { fresh: yearly.ready && !yearly.seen }]} popovertarget="account-menu" aria-label="Your account">
		{#if auth.profile}<Avatar of={auth.profile} size={30} eager />{:else}<User size={16} />{/if}
	</button>
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="action-menu" id="account-menu" popover bind:this={menu} onclick={(e) => (e.target as HTMLElement).closest('a') && close()}>
		{#if auth.username && auth.profile}
			<a class="who" href={profileHref(auth.username)} aria-current={page.url.pathname === profileHref(auth.username) ? 'page' : undefined}>
				<span class="paper"><Banner of={auth.profile} from="2.25rem 100%" /></span>
				<Avatar of={auth.profile} size={48} eager />
				<span><b>@{auth.username}</b><small>View profile</small></span>
			</a>
		{/if}
		{#if yearly.ready && yearly.year !== null}<a href={yearHref(yearly.year)} data-hue="violet"><span class="tile"><Play size={15} fill="currentColor" /></span>Your {yearly.year}</a>{/if}
		<a href="/saved" data-hue="lilac" aria-current={page.url.pathname === '/saved' ? 'page' : undefined}><span class="tile"><Bookmark size={16} /></span>Saved essays</a>
		<a href="/stats" data-hue="indigo" aria-current={page.url.pathname === '/stats' ? 'page' : undefined}><span class="tile"><ChartNoAxesColumn size={16} /></span>Stats</a>
		<a href="/settings" data-hue="sky" aria-current={page.url.pathname === '/settings' ? 'page' : undefined}><span class="tile"><Settings size={16} /></span>Settings</a>
		<a href="/keys" data-hue="sage" aria-current={page.url.pathname === '/keys' ? 'page' : undefined}><span class="tile"><KeyRound size={16} /></span>API keys</a>
		<button type="button" data-hue="aqua" onclick={() => theme.toggle()}><span class="tile">{#key theme.light}<i in:turn>{#if theme.light}<Moon size={16} />{:else}<Sun size={16} />{/if}</i>{/key}</span>{theme.light ? 'Dark theme' : 'Light theme'}</button>
		<a href="/about" data-hue="violet" aria-current={page.url.pathname === '/about' ? 'page' : undefined}><span class="tile"><Info size={16} /></span>About</a>
		<button type="button" data-hue="indigo" onclick={signOut}><span class="tile"><LogOut size={16} /></span>Sign out</button>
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
		width: 2.125rem;
		height: 2.125rem;
		border-radius: 50%;
		position: relative;
		transition: scale 0.25s var(--spring);
	}
	.trigger:hover {
		scale: 1.06;
	}
	.trigger:active {
		scale: 0.94;
	}
	/* Rows follow the paper down. */
	@media (prefers-reduced-motion: no-preference) {
		[popover]:popover-open > :global(*) { animation: rise-in 0.4s var(--ease) backwards; }
		[popover]:popover-open > :global(:nth-child(3)) { animation-delay: 30ms; }
		[popover]:popover-open > :global(:nth-child(4)) { animation-delay: 60ms; }
		[popover]:popover-open > :global(:nth-child(5)) { animation-delay: 90ms; }
		[popover]:popover-open > :global(:nth-child(6)) { animation-delay: 120ms; }
		[popover]:popover-open > :global(:nth-child(7)) { animation-delay: 150ms; }
		[popover]:popover-open > :global(:nth-child(8)) { animation-delay: 180ms; }
		[popover]:popover-open > :global(:nth-child(9)) { animation-delay: 210ms; }
	}
	.tile { overflow: hidden; }
	.tile i { display: grid; }
	/* a 44px target around a 34px button */
	.trigger::after {
		content: '';
		position: absolute;
		inset: -5px;
	}
	/* A year that has not been watched yet. */
	.fresh::before {
		content: '';
		position: absolute;
		inset: -2px;
		border-radius: 50%;
		padding: 2px;
		background: conic-gradient(var(--violet), var(--aqua), var(--sky), var(--lilac), var(--violet));
		mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
		animation: fade-in 0.6s backwards;
	}
	.empty {
		background: var(--btn);
		color: var(--ink);
	}
	[popover] {
		top: var(--menu-top);
		right: var(--edge);
		width: min(17rem, calc(100vw - 2 * var(--pad)));
	}
	[popover] > .who {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: end;
		gap: 0 0.75rem;
		margin-bottom: 0.375rem;
		padding: 0 0.75rem 0.5rem;
	}
	.who > :last-child {
		min-width: 0;
		padding-top: 0.375rem;
	}
	.paper {
		grid-column: 1 / -1;
		height: 4.25rem;
		margin: 0 -0.75rem;
		border-radius: 0.875rem;
		overflow: hidden;
	}
	.who > :global(.avatar) {
		position: relative;
		z-index: 1;
		margin-top: -1.625rem;
		box-shadow: 0 0 0 3px var(--card);
	}
	b {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		font: 460 1.125rem/1.3 var(--title);
		letter-spacing: -0.01em;
	}
	small {
		display: block;
		font: 400 0.8125rem/1.3 var(--ui);
		color: var(--hint);
	}
</style>
