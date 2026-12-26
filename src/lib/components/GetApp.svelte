<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { onMount } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fly } from 'svelte/transition';
	import { page } from '$app/state';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import Eye from './Eye.svelte';

	/**
	 * Tells whoever reads on an Android phone that there is an app, once they have looked around a
	 * little. Closed, it does not come back.
	 */
	const KEY = 'tractatus:app-offer';
	/** How many pages someone sees before they are asked for anything. */
	const PAGES = 3;

	let phone = $state(false);
	let seen = 0;
	let due = $state(false);
	const shown = $derived(due && page.url.pathname !== '/app' && !dialogs.busy);

	onMount(() => {
		try {
			phone = /android/i.test(navigator.userAgent) && !localStorage.getItem(KEY);
		} catch {
			/* it could not be told to stay away, so it does not begin */
		}
	});
	$effect(() => {
		void page.url.pathname;
		if (!phone || due || ++seen < PAGES) return;
		// Not while the page they asked for is still coming in.
		const timer = setTimeout(() => (due = true), 1200);
		return () => clearTimeout(timer);
	});

	/** Messages go above it. */
	$effect(() => {
		if (!shown) return;
		document.documentElement.style.setProperty('--offer', '4.25rem');
		return () => document.documentElement.style.removeProperty('--offer');
	});

	function enough() {
		phone = due = false;
		try {
			localStorage.setItem(KEY, 'seen');
		} catch {
			/* see above */
		}
	}
</script>

{#if shown}
	<aside aria-label="Tractatus for Android" transition:fly={{ y: 28, duration: prefersReducedMotion.current ? 0 : 420, easing: cubicOut }}>
		<a href="/app" onclick={enough}>
			<i><Eye open={1} from={0} lively size={24} /></i>
			<span><b>There is an app</b><small>Updates by itself</small></span>
			<em class="btn btn--primary">Get it</em>
		</a>
		<button type="button" class="iconbtn" aria-label="No, thanks" onclick={enough}><X size={17} /></button>
	</aside>
{/if}

<style>
	aside {
		position: fixed;
		z-index: 24;
		left: var(--edge, 0.75rem);
		right: var(--edge, 0.75rem);
		bottom: calc(var(--tabbar-h) + var(--safe-bottom) + var(--dock, 0px) + 0.625rem);
		display: flex;
		align-items: center;
		max-width: 26rem;
		margin-inline: auto;
		padding: 0.5rem 0.25rem 0.5rem 0.5rem;
		border-radius: 1.25rem;
		background: var(--raised);
		box-shadow: var(--shadow), var(--rim);
	}
	a {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
	}
	/* The app's own picture, as it will be on the home screen. */
	i {
		display: grid;
		flex: none;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 0.875rem;
		background: radial-gradient(circle at 50% -10%, #4a5ff0, #6a3fb0 34%, #000 72%);
		color: #fff;
	}
	span {
		flex: 1;
		min-width: 0;
	}
	b,
	small {
		display: block;
		font: 540 0.9375rem/1.3 var(--ui);
		letter-spacing: -0.005em;
	}
	small {
		font-weight: 400;
		font-size: 0.8125rem;
		letter-spacing: 0;
		color: var(--hint);
	}
	em {
		font-style: normal;
	}
	.iconbtn {
		width: 2.25rem;
		height: 2.75rem;
	}
</style>
