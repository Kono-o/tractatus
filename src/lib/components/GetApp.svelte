<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { onMount } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fly } from 'svelte/transition';
	import { page } from '$app/state';
	import { APP_ID } from '$lib/native';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import AppIcon from './AppIcon.svelte';

	/**
	 * Tells whoever reads on an Android phone that there is an app, whether or not they have an account.
	 * It waits until the first page can be read, and once answered it keeps quiet for a while. Where the
	 * app is installed, a link opens in it, but an address that was typed does not: there it offers to go over.
	 */
	const DAY = 86_400_000;
	type Related = Navigator & { getInstalledRelatedApps?: () => Promise<{ id?: string }[]> };

	let due = $state(false);
	let installed = $state(false);
	const key = $derived(installed ? 'tractatus:app-open' : 'tractatus:app-offer');
	const shown = $derived(due && !(installed ? /^\/(app|developers)(\/|$)/ : /^\/app$/).test(page.url.pathname) && !dialogs.busy);
	/** This very page, in the app. */
	const over = $derived(`intent://${(page.url.pathname + page.url.search).slice(1)}#Intent;scheme=${APP_ID};package=${APP_ID};end`);

	onMount(() => {
		if (!/android/i.test(navigator.userAgent)) return;
		const timer = setTimeout(async () => {
			installed = await ((navigator as Related).getInstalledRelatedApps?.() ?? Promise.resolve([])).then((apps) => apps.some(({ id }) => id === APP_ID), () => false);
			try {
				due = !(Number(localStorage.getItem(key)) > Date.now());
			} catch {
				/* it could not be told to stay away, so it does not begin */
			}
		}, 2200);
		return () => clearTimeout(timer);
	});

	/** Messages go above it. */
	$effect(() => {
		if (!shown) return;
		document.documentElement.style.setProperty('--offer', '4.25rem');
		return () => document.documentElement.style.removeProperty('--offer');
	});

	/** Nothing more about it for so many days. */
	function quiet(days: number) {
		due = false;
		try {
			localStorage.setItem(key, String(Date.now() + days * DAY));
		} catch {
			/* see above */
		}
	}
</script>

{#if shown}
	<aside aria-label="Tractatus for Android" transition:fly={{ y: 28, duration: prefersReducedMotion.current ? 0 : 420, easing: cubicOut }}>
		<a href={installed ? over : '/app'} onclick={() => quiet(installed ? 1 : 30)}>
			<AppIcon />
			{#if installed}<span><b>You have the app</b><small>This page opens there too</small></span>{:else}<span><b>There is an app</b><small>Updates by itself</small></span>{/if}
			<em class="btn btn--primary">{installed ? 'Open' : 'Get it'}</em>
		</a>
		<button type="button" class="iconbtn" aria-label="No, thanks" onclick={() => quiet(14)}><X size={17} /></button>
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
		box-shadow: var(--shadow);
	}
	a {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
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
