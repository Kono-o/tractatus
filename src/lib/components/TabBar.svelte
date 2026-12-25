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

<div class="tabbar">
<nav aria-label="Main">
	{@render place(NAV[0])}
	{@render place(NAV[1])}
	<button type="button" aria-label="Create" popovertarget="create-menu"><Plus size={21} /></button>
	<a href="/search" aria-current={path === '/search' ? 'page' : undefined}>
		<Search size={20} strokeWidth={1.6} /><span>Search</span>
	</a>
	{@render place(NAV[2])}
</nav>
</div>

<style>
	.tabbar {
		position: fixed;
		inset: auto 0 0;
		z-index: 20;
		background: color-mix(in srgb, var(--bg) 78%, transparent);
		backdrop-filter: blur(22px) saturate(1.5);
		border-top: 1px solid var(--rule);
	}
	nav {
		position: relative;
		z-index: 0;
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		height: calc(var(--tabbar-h) + var(--safe-bottom));
		padding-bottom: var(--safe-bottom);
		anchor-scope: --here;
		/* Not on the bar itself: a named element cannot blur what is behind it. */
		view-transition-name: tabbar;
	}
	button { display: grid; place-items: center; }
	button :global(svg) {
		width: 2.75rem;
		height: 2.75rem;
		padding: 0.6875rem;
		background: var(--accent);
		color: var(--bg);
		border-radius: 50%;
		transition: rotate 0.4s var(--spring), scale 0.2s var(--ease);
	}
	button:active :global(svg) { scale: 0.9; }
	:global(body:has(#create-menu:popover-open)) button :global(svg) { rotate: 135deg; }
	a {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 0.4375rem;
		font: 500 0.6875rem/1 var(--ui);
		color: var(--hint);
		transition: color 0.2s;
	}
	a :global(svg) { transition: scale 0.3s var(--spring); }
	a:active :global(svg) { scale: 0.85; }
	a[aria-current] { color: var(--ink); }
	/* A pill behind the current place, which slides to the next one. */
	@supports (left: anchor(left)) and (anchor-scope: --here) {
		a[aria-current] :global(svg) { anchor-name: --here; }
		nav:has(a[aria-current])::before {
			content: '';
			position: absolute;
			z-index: -1;
			position-anchor: --here;
			top: calc(anchor(top) - 5px);
			left: calc(anchor(left) - 15px);
			width: 50px;
			height: 30px;
			border-radius: 99px;
			background: var(--raised);
			transition: left 0.45s var(--spring);
		}
	}
	@media (min-width: 900px) {
		.tabbar { display: none; }
	}
</style>
