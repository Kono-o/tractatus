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
	button { position: relative; display: grid; place-items: center; }
	/* The light of the page gathers under it. */
	button::before {
		content: '';
		position: absolute;
		z-index: -1;
		width: 3.25rem;
		height: 3.25rem;
		border-radius: 50%;
		background: conic-gradient(var(--lit-2, #9a5fd0), var(--lit-3, #ee6f6a), var(--lit-4, #f08a3c), var(--lit-1, #2450e0), var(--lit-2, #9a5fd0));
		filter: blur(11px);
		opacity: 0.42;
		transition: opacity 0.35s, scale 0.5s var(--spring);
	}
	button:active::before,
	:global(body:has(#create-menu:popover-open)) button::before { opacity: 0.85; scale: 1.18; }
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
	/* The one that was chosen does its trick on arrival. */
	@media (prefers-reduced-motion: no-preference) {
		a[aria-current] :global(svg) { animation: var(--does, do-hop) 0.65s 0.1s var(--ease); }
		a[aria-current] :global(.lucide-library-big > :last-child) { transform-origin: 18px 20px; animation: tip 0.9s 0.1s var(--ease); }
	}
	@keyframes tip {
		30% { transform: rotate(18deg); }
		60% { transform: rotate(-7deg); }
	}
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
			background: linear-gradient(color-mix(in srgb, var(--lit-3, var(--raised)) 16%, var(--raised)), var(--raised));
			transition: left 0.45s var(--spring);
		}
	}
	@media (min-width: 900px) {
		.tabbar { display: none; }
	}
</style>
