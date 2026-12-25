<script lang="ts">
	import Bell from '@lucide/svelte/icons/bell';
	import Search from '@lucide/svelte/icons/search';
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import CreateMenu from './CreateMenu.svelte';
	import AccountMenu from './AccountMenu.svelte';
	import Logo from './Logo.svelte';
	import { NAV, isCurrent } from './nav';

	/** With a keyboard to hand, search opens over the page. On a phone it is a page of its own. */
	function openSearch(event: MouseEvent) {
		if (event.ctrlKey || event.metaKey || event.shiftKey || !matchMedia('(min-width: 900px)').matches) return;
		event.preventDefault();
		dialogs.search = true;
	}
</script>

<header>
	<div class="bar">
		<Logo />
		<nav aria-label="Main">
			{#each NAV as { href, label } (href)}
				<a {href} aria-current={isCurrent(href, page.url.pathname) ? 'page' : undefined}>{label}</a>
			{/each}
		</nav>
		<div class="end">
			<a class="search" href="/search" aria-current={page.url.pathname === '/search' ? 'page' : undefined} aria-label="Search" onclick={openSearch}><Search size={20} strokeWidth={1.75} /><span>Search</span><kbd>/</kbd></a>
			{#if auth.signedIn}
				<a class="bell" href="/notifications" aria-label={social.unread ? `Notifications, ${social.unread} new` : 'Notifications'} aria-current={page.url.pathname === '/notifications' ? 'page' : undefined}>
					<Bell size={20} strokeWidth={1.75} />{#if social.unread}<i aria-hidden="true"></i>{/if}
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
		background: color-mix(in srgb, var(--bg) 78%, transparent);
		backdrop-filter: blur(20px) saturate(1.6);
		border-bottom: 1px solid color-mix(in srgb, var(--rule) 80%, transparent);
		view-transition-name: header;
	}
	/* At the top of a page the light shows through; the bar gathers itself as you scroll. */
	@supports (animation-timeline: scroll()) {
		header {
			background: none;
			backdrop-filter: none;
			border-color: transparent;
			animation: gather linear both;
			animation-timeline: scroll(root);
			animation-range: 0 5rem;
		}
	}
	@keyframes gather {
		to {
			background-color: color-mix(in srgb, var(--bg) 78%, transparent);
			backdrop-filter: blur(20px) saturate(1.6);
			border-color: color-mix(in srgb, var(--rule) 80%, transparent);
		}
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
	.bell :global(svg) {
		transform-origin: 50% 10%;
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
	@media (prefers-reduced-motion: no-preference) {
		.bell:hover :global(svg) {
			animation: ring 0.7s var(--ease);
		}
	}
	@keyframes ring {
		20% { rotate: 14deg; }
		45% { rotate: -11deg; }
		70% { rotate: 6deg; }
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
			box-shadow: inset 0 -2px var(--accent);
		}
		@supports (left: anchor(left)) and (anchor-scope: --page) {
			nav a[aria-current] {
				box-shadow: none;
				anchor-name: --page;
			}
			nav:has([aria-current])::after {
				content: '';
				position: absolute;
				position-anchor: --page;
				left: anchor(left);
				right: anchor(right);
				bottom: -1px;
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
			background: var(--surf);
			font-size: 0.875rem;
		}
		.search:hover {
			background: var(--raised);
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
			background: var(--raised);
			font: 0.6875rem/1.2 var(--mono);
		}
	}
	@media (max-width: 899px) {
		.search { display: none; }
		.bar { gap: 0; }
	}
</style>
