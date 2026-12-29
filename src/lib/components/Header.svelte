<script lang="ts">
	import Bell from '@lucide/svelte/icons/bell';
	import MessagesSquare from '@lucide/svelte/icons/messages-square';
	import Search from '@lucide/svelte/icons/search';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { count } from '$lib/format';
	import { swap } from '$lib/motion';
	import { net } from '$lib/offline/net.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import CreateMenu from './CreateMenu.svelte';
	import AccountMenu from './AccountMenu.svelte';
	import Logo from './Logo.svelte';
	import Pane from './Pane.svelte';
	import { NAV, isCurrent } from './nav';

	/** With a keyboard to hand, search opens over the page. On a phone it is a page of its own. */
	function openSearch(event: MouseEvent) {
		if (event.ctrlKey || event.metaKey || event.shiftKey || !matchMedia('(min-width: 900px)').matches) return;
		event.preventDefault();
		dialogs.search = true;
	}
</script>

<header>
	<Pane />
	<div class="bar">
		<Logo />
		{#if !net.online}
			<button type="button" class="offline" aria-haspopup="dialog" aria-label="Offline{net.waiting.length ? `, ${count(net.waiting.length, 'change')} waiting` : ''}" onclick={() => (dialogs.offline = true)} transition:swap><WifiOff size={15} strokeWidth={2} /><span>Offline</span>{#if net.waiting.length}<b>{net.waiting.length}</b>{/if}</button>
		{/if}
		<nav aria-label="Main">
			{#each NAV as { href, label } (href)}
				<a {href} aria-current={isCurrent(href, page.url.pathname) ? 'page' : undefined}>{label}</a>
			{/each}
		</nav>
		<div class="end">
			<a class="search" href="/search" aria-current={page.url.pathname === '/search' ? 'page' : undefined} aria-label="Search" onclick={openSearch}><Search size={20} strokeWidth={1.75} /><span>Search</span><kbd>/</kbd></a>
			{#if auth.signedIn}
				<a class="bell talk" href="/messages" aria-label={social.chats ? `Messages, ${social.chats} new` : 'Messages'} aria-current={page.url.pathname.startsWith('/messages') ? 'page' : undefined}>
					<MessagesSquare size={20} strokeWidth={1.75} />{#if social.chats}<i aria-hidden="true"></i>{/if}
				</a>
				<a class="bell" href="/notifications" aria-label={social.unread ? `Notifications, ${social.unread} new` : 'Notifications'} aria-current={page.url.pathname === '/notifications' ? 'page' : undefined}>
					{#key social.unread > 0}<Bell size={20} strokeWidth={1.75} />{/key}{#if social.unread}<i aria-hidden="true"></i>{/if}
				</a>
			{/if}
			<CreateMenu />
			<AccountMenu />
		</div>
	</div>
</header>

<style>
	header {
		position: sticky;
		top: 0;
		z-index: 20;
		padding-top: var(--safe-top);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: clamp(1rem, 3vw, 2.5rem);
		height: var(--header-h);
		max-width: 76rem;
		margin-inline: auto;
		padding-inline: var(--pad);
	}
	nav {
		display: none;
	}
	.offline {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		height: 2rem;
		margin-left: -0.5rem;
		padding-inline: 0.625rem;
		border-radius: 99px;
		background: var(--sky-tint);
		color: var(--sky);
		font: 520 0.8125rem var(--ui);
	}
	.offline b {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	@media (max-width: 479px) {
		.offline {
			margin-left: 0.25rem;
		}
		.offline span {
			display: none;
		}
		.offline:not(:has(b)) {
			width: 2rem;
			justify-content: center;
			padding: 0;
		}
	}
	.end {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-left: auto;
	}
	.bell,
	.search {
		position: relative;
		display: grid;
		place-items: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 50%;
		color: var(--muted);
		transition: color 0.2s, background-color 0.2s;
	}
	:is(.bell, .search):is(:hover, [aria-current]) {
		color: var(--ink);
	}
	.bell:hover {
		background: var(--surf);
	}
	.bell i {
		position: absolute;
		top: 0.5rem;
		right: 0.5625rem;
		width: 0.5625rem;
		height: 0.5625rem;
		border-radius: 50%;
		background: var(--heart);
		animation: land 0.5s var(--spring);
	}
	@keyframes land {
		from {
			scale: 0;
		}
	}
	.search :is(span, kbd) {
		display: none;
	}
	/* It rings when there is news, and the dot goes on calling until it is read. */
	@media (prefers-reduced-motion: no-preference) {
		.bell:not(.talk):has(i) :global(svg) {
			animation: do-ring 0.8s 0.6s var(--ease);
		}
		.bell i::after {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: 50%;
			background: inherit;
			animation: call 3s 1.4s ease-out infinite;
		}
	}
	@keyframes call {
		40%, to { scale: 2.6; opacity: 0; }
	}
	@media (min-width: 900px) {
		nav {
			position: relative;
			display: flex;
			align-self: stretch;
			gap: 1.75rem;
			anchor-scope: --page;
		}
		nav a {
			display: inline-flex;
			align-items: center;
			font: 480 0.9375rem var(--ui);
			color: var(--muted);
			transition: color 0.2s;
		}
		nav a:hover {
			color: var(--ink);
		}
		nav a[aria-current] {
			color: var(--ink);
			background: linear-gradient(var(--accent) 0 0) 0 calc(100% - 0.875rem) / 100% 2px no-repeat;
		}
		@supports (left: anchor(left)) and (anchor-scope: --page) {
			nav a[aria-current] {
				background: none;
				anchor-name: --page;
			}
			nav:has([aria-current])::after {
				content: '';
				position: absolute;
				position-anchor: --page;
				left: anchor(left);
				right: anchor(right);
				bottom: 0.875rem;
				height: 2px;
				border-radius: 2px;
				background: var(--accent);
				transition: left 0.4s var(--ease), right 0.4s var(--ease);
			}
		}
		.search {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			width: clamp(9rem, 17vw, 14rem);
			height: 2.25rem;
			padding-inline: 0.75rem 0.5rem;
			border-radius: 99px;
			background: var(--btn);
			font-size: 0.875rem;
		}
		.search:hover {
			background: var(--btn-over);
		}
		.search :global(svg) {
			width: 15px;
		}
		.search :is(span, kbd) {
			display: block;
		}
		kbd {
			margin-left: auto;
			padding: 0.1875rem 0.5rem;
			border-radius: 99px;
			background: var(--chosen);
			font: 0.6875rem/1.2 var(--mono);
		}
	}
	@media (max-width: 899px) {
		.search { display: none; }
		.bar { gap: 0; }
		.end { gap: 0.25rem; }
	}
</style>
