<script lang="ts">
	import { MAKER, SOURCE } from '$lib/maker';
	import '../styles/app.css';
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, onNavigate } from '$app/navigation';
	import { navigating, page, updated } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { lightOf } from '$lib/light';
	import { isNativeApp, startNativeShell } from '$lib/native';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { diary } from '$lib/stores/diary.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import AuthForm from '$lib/components/AuthForm.svelte';
	import Header from '$lib/components/Header.svelte';
	import Light from '$lib/components/Light.svelte';
	import ListSheet from '$lib/components/ListSheet.svelte';
	import LogSheet from '$lib/components/LogSheet.svelte';
	import PickSheet from '$lib/components/PickSheet.svelte';
	import RecoverySheet from '$lib/components/RecoverySheet.svelte';
	import ReportSheet from '$lib/components/ReportSheet.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import TabBar from '$lib/components/TabBar.svelte';
	import Toasts from '$lib/components/Toasts.svelte';
	import UpdatePrompt from '$lib/components/UpdatePrompt.svelte';
	import titleFont from '@fontsource-variable/newsreader/files/newsreader-latin-opsz-normal.woff2?url';
	import uiFont from '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2?url';

	let { children } = $props();

	/** The editor brings its own bar and hides everything else. */
	const focused = $derived(page.route.id === '/write/[id]' || page.route.id === '/write/new');

	/** Only downloaded when first opened. */
	const quickSearch = () => import('$lib/components/QuickSearch.svelte');
	const welcome = () => import('$lib/components/Welcome.svelte');
	let native = $state(false);

	/** The server cannot know the hour where the reader is. */
	let hour = $state(18);
	const lit = $derived(lightOf(page.error ? null : page.route.id, page.data, hour));
	// What glows elsewhere takes its colours from the same light.
	$effect(() => {
		const root = document.documentElement.style;
		lit.mood.slice(1).forEach((colour, i) => root.setProperty(`--lit-${i + 1}`, colour));
	});

	onMount(() => {
		theme.start();
		hour = new Date().getHours();
		auth.start();
		native = isNativeApp();
		void startNativeShell(() => dialogs.closeTop());
		return social.watch();
	});

	$effect(() => {
		const reader = auth.userId;
		untrack(() => {
			diary.follow(reader);
			void shelf.load(reader);
			void social.load(reader);
		});
	});

	// After a release the old files are gone from the server, so take the new ones between two pages.
	beforeNavigate(({ to, willUnload, cancel }) => {
		if (!updated.current || willUnload || !to?.url || focused) return;
		cancel();
		location.href = to.url.href;
	});

	onNavigate((navigation) => {
		if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		// Typing in search rewrites the address; that is not a page change.
		if (navigation.from?.url.pathname === navigation.to?.url.pathname) return;
		// A cover that was pressed flies to its place on the book's page.
		// So does the picture of an essay. Those pages have one standing there already, and only one can make the trip.
		const has = (route?: string | null) => (/\/book\/\[olid\]$/.test(route ?? '') ? '.cover' : route === '/[username]/[slug]' ? '.essay-cover' : null);
		const kind = has(navigation.from?.route.id) ? null : has(navigation.to?.route.id);
		const pressed = navigation.type === 'link' ? (navigation.event?.target as Element | null) : null;
		const flying = kind ? (pressed?.closest(kind === '.cover' ? 'a, article, li' : 'article')?.querySelector<HTMLElement>(kind) ?? null) : null;
		if (flying) flying.style.viewTransitionName = 'jacket';
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
				if (flying) flying.style.viewTransitionName = '';
			});
		});
	});

	function onkeydown(event: KeyboardEvent) {
		const palette = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
		if (!palette && (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey)) return;
		if (focused || (event.target as HTMLElement).closest(palette ? 'dialog' : 'input, textarea, select, [contenteditable], dialog')) return;
		event.preventDefault();
		if (!palette && page.route.id === '/search') document.querySelector<HTMLInputElement>('main input[type=search]')?.focus();
		else dialogs.search = true;
	}
</script>

<svelte:window
	{onkeydown}
	onoffline={() => toasts.show('You are offline. What you write is kept on this device', { mark: 'offline' })}
	ononline={() => toasts.show('Back online', { mark: 'online' })}
/>
<svelte:head>
	<link rel="preload" href={titleFont} as="font" type="font/woff2" crossorigin="anonymous" />
	<link rel="preload" href={uiFont} as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

<Light {lit} busy={Boolean(navigating.to)} />
{#if focused}
	{@render children()}
{:else}
	<a class="skip" href="#main">Skip to content</a>
	<div class="app">
		<Header />
		<main id="main" tabindex="-1">{@render children()}</main>
		<footer>
			<p><a href="/about">About</a><a href="/developers">API</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a>{#if !native}<a href="/feed.xml" data-sveltekit-reload>RSS</a>{/if}</p>
			<a class="maker" href={MAKER.href} target="_blank" rel="noopener">Made by<img src={MAKER.face} alt="" width="20" height="20" loading="lazy" /><b>{MAKER.name}</b></a>
			<a href={SOURCE} target="_blank" rel="noopener">Version {__APP_VERSION__}</a>
		</footer>
	</div>
	<TabBar />
{/if}

{#if dialogs.signIn}
	<Sheet title="Tractatus" onclose={() => (dialogs.signIn = null)}>
		<AuthForm reason={dialogs.signIn.reason} ondone={() => (dialogs.signIn = null)} />
	</Sheet>
{/if}
{#if dialogs.log}
	{#key dialogs.log}
		<LogSheet {...dialogs.log} />
	{/key}
{/if}
{#if dialogs.pick}<PickSheet {...dialogs.pick} />{/if}
{#if dialogs.lists && auth.signedIn}<ListSheet book={dialogs.lists} />{/if}
{#if dialogs.search}
	{#await quickSearch() then { default: QuickSearch }}<QuickSearch />{/await}
{/if}
{#if dialogs.report}<ReportSheet {...dialogs.report} />{/if}
{#if dialogs.recovery && auth.signedIn}<RecoverySheet />{/if}
{#if dialogs.welcome && auth.signedIn}
	{#await welcome() then { default: Welcome }}<Welcome />{/await}
{/if}
{#if native}<UpdatePrompt writing={focused} />{/if}
<Toasts />

<style>
	.app {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
		padding-bottom: calc(var(--tabbar-h) + var(--safe-bottom));
	}
	main {
		flex: 1;
		width: 100%;
		outline: none;
	}
	footer {
		padding: 4.5rem var(--pad) 1.75rem;
		font: 0.8125rem var(--ui);
		text-align: center;
		color: var(--hint);
	}
	footer p {
		display: flex;
		justify-content: center;
		gap: 1.25rem;
		margin-bottom: 0.625rem;
		color: var(--muted);
	}
	.maker {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		margin-right: 0.75rem;
	}
	.maker b {
		font-weight: 520;
		color: var(--ink);
	}
	.maker img {
		width: 1.375rem;
		height: 1.375rem;
		padding: 0.125rem;
		border-radius: 50%;
		background: #000;
		transition: rotate 0.5s var(--spring);
	}
	.maker:hover img {
		rotate: -14deg;
	}
	footer a:hover {
		color: var(--ink);
	}
	.skip {
		position: fixed;
		z-index: 40;
		top: -4rem;
		left: 1rem;
		padding: 0.5rem 1rem;
		background: var(--ink);
		color: var(--bg);
		border-radius: 0 0 0.75rem 0.75rem;
	}
	.skip:focus {
		top: 0;
	}
</style>
