<script lang="ts">
	import '../styles/app.css';
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, onNavigate } from '$app/navigation';
	import { page, updated } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { isNativeApp, startNativeShell } from '$lib/native';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { diary } from '$lib/stores/diary.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import AuthForm from '$lib/components/AuthForm.svelte';
	import Header from '$lib/components/Header.svelte';
	import ListSheet from '$lib/components/ListSheet.svelte';
	import LogSheet from '$lib/components/LogSheet.svelte';
	import PickSheet from '$lib/components/PickSheet.svelte';
	import RecoverySheet from '$lib/components/RecoverySheet.svelte';
	import ReportSheet from '$lib/components/ReportSheet.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import TabBar from '$lib/components/TabBar.svelte';
	import Toasts from '$lib/components/Toasts.svelte';
	import UpdatePrompt from '$lib/components/UpdatePrompt.svelte';


	let { children } = $props();

	/** The editor brings its own bar and hides everything else. */
	const focused = $derived(page.route.id === '/write/[id]' || page.route.id === '/write/new');

	/** Only downloaded when first opened. */
	const quickSearch = () => import('$lib/components/QuickSearch.svelte');
	let native = $state(false);

	onMount(() => {
		theme.start();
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
		if (navigation.from?.route.id === navigation.to?.route.id) return;
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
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

<svelte:window {onkeydown} />

{#if focused}
	{@render children()}
{:else}
	<a class="skip" href="#main">Skip to content</a>
	<div class="app">
		<Header />
		<main id="main" tabindex="-1">{@render children()}</main>
		<footer>
			<p><a href="/about">About</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a>{#if !native}<a href="/feed.xml" data-sveltekit-reload>RSS</a>{/if}</p>
			<a href="https://github.com/Kono-o/tractatus" target="_blank" rel="noopener">TRACTATUS V{__APP_VERSION__}</a> — made by Arya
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
{#if native}<UpdatePrompt />{/if}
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
		padding: 3rem var(--pad) 1.25rem;
		font: 0.625rem var(--mono);
		letter-spacing: 0.04em;
		text-align: center;
		color: var(--hint);
	}
	footer p {
		display: flex;
		justify-content: center;
		gap: 1.25rem;
		margin-bottom: 0.625rem;
		font: 0.75rem var(--ui);
		letter-spacing: 0;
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
		border-radius: 0 0 6px 6px;
	}
	.skip:focus {
		top: 0;
	}
	:global(::view-transition-old(root)),
	:global(::view-transition-new(root)) {
		animation-duration: 0.16s;
	}
</style>
