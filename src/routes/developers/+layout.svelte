<script lang="ts">
	import { onMount } from 'svelte';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import TableOfContents from '@lucide/svelte/icons/table-of-contents';
	import { page } from '$app/state';
	import { PAGES } from '$lib/api/docs';
	import DocsNav from '$lib/components/docs/DocsNav.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import { docs } from '$lib/stores/docs.svelte';

	let { children } = $props();
	const here = $derived(PAGES.findIndex((p) => p.href === page.url.pathname));
	const [before, after] = $derived([PAGES[here - 1], PAGES[here + 1]]);
	let contents = $state(false);
	onMount(() => docs.recall());

	/** The call that has reached the top of the screen, for the light beside its name. */
	let at = $state<string | null>(null);
	let body = $state<HTMLElement>();
	$effect(() => {
		void page.url.pathname;
		at = null;
		const calls = [...(body?.querySelectorAll('[data-call]') ?? [])];
		if (!calls.length) return;
		const inside = new Set<Element>();
		const watch = new IntersectionObserver((entries) => {
			for (const e of entries) inside[e.isIntersecting ? 'add' : 'delete'](e.target);
			at = calls.find((c) => inside.has(c))?.id ?? at;
		}, { rootMargin: '-18% 0px -62%' });
		calls.forEach((c) => watch.observe(c));
		return () => watch.disconnect();
	});
</script>

<div class="shell docs">
	<aside><DocsNav {at} /></aside>
	<div class="body" bind:this={body}>
		<!-- Going from page to page here, only this moves. -->
		<div data-stage>{@render children()}</div>
		<nav class="on" aria-label="Next and previous page">
			{#if before}<a href={before.href}><ArrowLeft size={17} /><span><small>Before this</small>{before.name}</span></a>{/if}
			{#if after}<a class="after" href={after.href}><span><small>After this</small>{after.name}</span><ArrowRight size={17} /></a>{/if}
		</nav>
	</div>
</div>

<button type="button" class="contents btn" aria-haspopup="dialog" onclick={() => (contents = true)}><TableOfContents size={16} />{PAGES[here]?.name ?? 'Contents'}</button>
{#if contents}<Sheet title="API documentation" onclose={() => (contents = false)}><DocsNav {at} onleave={() => (contents = false)} /></Sheet>{/if}

<style>
	.docs {
		padding-bottom: 3rem;
	}
	.body {
		min-width: 0;
	}
	aside {
		display: none;
	}
	.on {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding-top: 3.5rem;
	}
	.on a {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.75rem 1.125rem;
		border-radius: 1.125rem;
		background: var(--btn);
		box-shadow: var(--rim);
		font: 500 0.9375rem/1.35 var(--ui);
		transition: background-color 0.2s, scale 0.3s var(--spring);
	}
	.on a:active {
		scale: 0.97;
	}
	.on small {
		display: block;
		font-size: 0.75rem;
		color: var(--hint);
	}
	.on :global(svg) {
		color: var(--hint);
		transition: transform 0.35s var(--spring), color 0.2s;
	}
	.after {
		margin-left: auto;
		text-align: right;
	}
	@media (hover: hover) {
		.on a:hover {
			background: var(--btn-over);
		}
		.on a:hover :global(svg) {
			color: var(--ink);
			transform: translateX(-3px);
		}
		.on .after:hover :global(svg) {
			transform: translateX(3px);
		}
	}
	/* On a phone the contents are where the thumb is. */
	.contents {
		position: fixed;
		z-index: 12;
		left: 50%;
		bottom: calc(var(--tabbar-h) + var(--safe-bottom) + 0.625rem);
		translate: -50% 0;
		background: var(--raised);
		box-shadow: var(--rim), var(--shadow);
	}
	@media (max-width: 999px) {
		:global(html:has(.contents)) {
			--dock: 3.5rem;
		}
		.docs {
			padding-bottom: 5rem;
		}
	}
	@media (min-width: 1000px) {
		.contents {
			display: none;
		}
		.docs {
			display: grid;
			grid-template-columns: 12.5rem minmax(0, 1fr);
			gap: clamp(2rem, 4vw, 3.5rem);
		}
		aside {
			display: block;
			position: sticky;
			top: calc(var(--header-h) + 1rem);
			align-self: start;
			max-height: calc(100dvh - var(--header-h) - 1rem);
			margin-left: -0.75rem;
			padding: 1.25rem 0 2rem;
			overflow-y: auto;
			overscroll-behavior: contain;
			scrollbar-width: none;
		}
	}
</style>
