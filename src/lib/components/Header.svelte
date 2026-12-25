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
			{#each NAV as { href, label, icon: Icon } (href)}
				<a {href} aria-current={isCurrent(href, page.url.pathname) ? 'page' : undefined}><Icon size={15} strokeWidth={1.75} />{label}</a>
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
		background: var(--bg);
		border-bottom: 1px solid var(--rule);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: clamp(1rem, 3vw, 2.25rem);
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
	.bell {
		position: relative;
		display: grid;
		place-items: center;
		width: 2.625rem;
		height: 2.625rem;
		margin-left: -0.5rem;
		color: var(--hint);
	}
	.bell:is(:hover, [aria-current]) {
		color: var(--ink);
	}
	.bell i {
		position: absolute;
		top: 0.5625rem;
		right: 0.625rem;
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 50%;
		background: var(--heart);
		box-shadow: 0 0 0 2px var(--bg);
	}
	.search {
		display: grid;
		place-items: center;
		width: 2.625rem;
		height: 2.625rem;
		color: var(--hint);
	}
	.search:is(:hover, [aria-current]) {
		color: var(--ink);
	}
	.search :is(span, kbd) {
		display: none;
	}
	@media (min-width: 900px) {
		nav {
			display: flex;
			align-self: stretch;
			gap: 1.75rem;
		}
		nav a {
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
			margin-bottom: -1px;
			border-bottom: 2px solid transparent;
			font-size: 0.875rem;
			color: var(--hint);
			transition: color 0.15s;
		}
		nav a:hover {
			color: var(--muted);
		}
		nav a[aria-current] {
			color: var(--ink);
			border-color: var(--accent);
		}
		.bell {
			margin-left: 0;
		}
		.search {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			width: clamp(8rem, 15vw, 13rem);
			height: 2.125rem;
			padding-inline: 0.625rem;
			border: 1px solid var(--rule);
			border-radius: var(--radius);
			background: var(--surf);
			font-size: 0.8125rem;
			transition: border-color 0.15s;
		}
		.search:hover {
			border-color: var(--feed-rule);
		}
		.search :global(svg) {
			width: 15px;
		}
		.search :is(span, kbd) {
			display: block;
		}
		kbd {
			margin-left: auto;
			font: 0.6875rem var(--mono);
		}
	}
	@media (max-width: 899px) {
		.search { display: none; }
		.bar { gap: 0; }
		.end { gap: 0.625rem; }
		.bell { margin: 0; }
	}
</style>
