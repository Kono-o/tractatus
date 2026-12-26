<script lang="ts">
	import { onMount } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fly } from 'svelte/transition';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import { page } from '$app/state';
	import { bathed } from '$lib/stores/light.svelte';
	import { NAV, isCurrent } from './nav';

	const path = $derived(page.url.pathname);
	/** On a book's page something of its own lies along the bar. */
	const docked = $derived(page.route.id === '/book/[olid]');
	/** The menu the button opens is up. It belongs to the header. */
	let making = $state(false);
	onMount(() => {
		const menu = document.getElementById('create-menu');
		const turned = (e: Event) => (making = (e as ToggleEvent).newState === 'open');
		menu?.addEventListener('beforetoggle', turned);
		return () => menu?.removeEventListener('beforetoggle', turned);
	});
	/** Which of the five columns holds the page. The one in the middle is a button. */
	const at = $derived(isCurrent(NAV[0].href, path) ? 0 : isCurrent(NAV[1].href, path) ? 1 : path === '/search' ? 3 : isCurrent(NAV[2].href, path) ? 4 : -1);
</script>

{#snippet place({ href, label, icon: Icon }: (typeof NAV)[number])}
	<a {href} aria-current={isCurrent(href, path) ? 'page' : undefined}>
		<Icon size={20} strokeWidth={1.6} />
		<span>{label}</span>
	</a>
{/snippet}

<div class={["tabbar", { docked, making }]} {@attach bathed} transition:fly={{ y: 72, opacity: 1, duration: prefersReducedMotion.current ? 0 : 320, easing: cubicOut }}>
<nav aria-label="Main">
	<i class="here" style:--at={at} hidden={at < 0}></i>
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
		background: var(--bg);
	}
	/* What scrolls under it is gone before it gets there. */
	.tabbar::before {
		content: '';
		position: absolute;
		inset: auto 0 100%;
		height: 1.75rem;
		background: linear-gradient(transparent, var(--bg));
		pointer-events: none;
	}
	.docked::before {
		display: none;
	}
	nav {
		position: relative;
		z-index: 0;
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		height: calc(var(--tabbar-h) + var(--safe-bottom));
		padding-bottom: var(--safe-bottom);
	}
	button { position: relative; display: grid; place-items: center; }
	/* The light of the page gathers under it. */
	button::before {
		content: '';
		position: absolute;
		z-index: -1;
		width: 5.25rem;
		height: 5.25rem;
		background:
			radial-gradient(circle at 40% 42%, color-mix(in srgb, var(--lit-2) 46%, transparent), transparent 34%),
			radial-gradient(circle at 60% 42%, color-mix(in srgb, var(--lit-3) 46%, transparent), transparent 34%),
			radial-gradient(circle at 50% 60%, color-mix(in srgb, var(--lit-4) 42%, transparent), transparent 34%);
		opacity: 0.6;
		transition: opacity 0.35s, scale 0.5s var(--spring);
		animation: spin 11s linear infinite;
	}
	button:active::before,
	.making button::before { opacity: 1; scale: 1.22; }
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
	.making button :global(svg) { rotate: 135deg; }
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
	.here {
		position: absolute;
		z-index: -1;
		top: 0.5rem;
		left: 0;
		display: grid;
		justify-items: center;
		width: 20%;
		translate: calc(var(--at) * 100%) 0;
		transition: translate 0.45s var(--spring);
	}
	.here::before {
		content: '';
		width: 3.25rem;
		height: 2rem;
		border-radius: 99px;
		background: linear-gradient(color-mix(in srgb, var(--lit-3, var(--raised)) 16%, var(--raised)), var(--raised));
	}
	@media (min-width: 900px) {
		.tabbar { display: none; }
	}
</style>
