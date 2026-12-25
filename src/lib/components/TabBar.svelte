<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import { page } from '$app/state';
	import { NAV, isCurrent } from './nav';

	const path = $derived(page.url.pathname);
</script>

{#snippet place({ href, label, icon: Icon }: (typeof NAV)[number])}
	<a {href} aria-current={isCurrent(href, path) ? 'page' : undefined}>
		<Icon size={20} strokeWidth={1.6} />
		<span>{label}</span>
	</a>
{/snippet}

<nav aria-label="Main">
	{@render place(NAV[0])}
	{@render place(NAV[1])}
	<button type="button" aria-label="Create" popovertarget="create-menu"><Plus size={21} /></button>
	<a href="/search" aria-current={path === '/search' ? 'page' : undefined}>
		<Search size={20} strokeWidth={1.6} /><span>Search</span>
	</a>
	{@render place(NAV[2])}
</nav>

<style>
	nav {
		position: fixed;
		inset: auto 0 0;
		z-index: 20;
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		height: calc(var(--tabbar-h) + var(--safe-bottom));
		padding-bottom: var(--safe-bottom);
		background: var(--bg);
		border-top: 1px solid var(--rule);
	}
	button { display: grid; place-items: center; }
	button :global(svg) {
		width: 2.25rem;
		height: 2.25rem;
		padding: 0.4375rem;
		background: var(--ink);
		color: var(--bg);
		border-radius: 50%;
		transition: rotate 200ms var(--ease);
	}
	:global(body:has(#create-menu:popover-open)) button :global(svg) { rotate: 45deg; }
	a {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 0.1875rem;
		font: 500 0.6875rem/1 var(--ui);
		color: var(--hint);
	}
	a[aria-current] {
		color: var(--accent);
		box-shadow: inset 0 2px var(--accent);
	}
	@media (min-width: 900px) {
		nav {
			display: none;
		}
	}
</style>
