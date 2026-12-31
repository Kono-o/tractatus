<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import Link2 from '@lucide/svelte/icons/link-2';
	import MessageSquareQuote from '@lucide/svelte/icons/message-square-quote';
	import Send from '@lucide/svelte/icons/send';
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import type { Ref } from '$lib/api/schema';
	import { anchored } from '$lib/anchored';
	import { swap } from '$lib/motion';
	import { LONGEST, forget, quoteIn, selected, show } from '$lib/passage';
	import { refHref, type Quotable } from '$lib/refs';
	import { siteOrigin } from '$lib/site';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';

	/**
	 * What can be done with words that were selected in a text: comment on them, send them to somebody,
	 * or copy a link that leads to them. Beside the words for a mouse; under a thumb it lies at the bottom,
	 * because the phone puts its own buttons beside them. It also finds the passage such a link names.
	 */
	let { root, of, oncomment }: { root: HTMLElement | undefined; of: Quotable; oncomment: (quote: string) => void } = $props();

	let chosen = $state.raw<{ quote: string; rect: DOMRect } | null>(null);
	let docked = $state(false);
	let timer: ReturnType<typeof setTimeout>;
	let pressing = false;

	/** Once the hand has come to rest. */
	function look() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (pressing) return;
			const now = selected(root);
			docked = matchMedia('(pointer: coarse)').matches;
			chosen = now && { quote: now.quote, rect: now.range.getBoundingClientRect() };
		}, 120);
	}
	const long = $derived((chosen?.quote.length ?? 0) > LONGEST);
	const quoted = $derived<Ref | null>(chosen && { ...of, quote: chosen.quote });

	function done() {
		getSelection()?.removeAllRanges();
		chosen = null;
	}
	function comment() {
		const { quote } = chosen!;
		done();
		oncomment(quote);
	}
	function send() {
		const ref = quoted!;
		if (dialogs.requireSignIn(auth.signedIn, 'Sign in to send this to somebody.')) dialogs.send = ref;
		done();
	}
	async function copy() {
		await copyText(new URL(refHref(quoted!)!, siteOrigin()).href).then(() => toasts.copied('Link to the passage copied', 'link'), () => toasts.error('Could not copy.'));
		done();
	}

	/** The address names a passage. It is looked for once the text is there. */
	const wanted = $derived(quoteIn(page.url.hash));
	$effect(() => {
		if (!root || !wanted) return;
		const place = root;
		// Pictures and formulas above it may still push it down.
		const timer = setTimeout(() => show(place, wanted) || toasts.error('That passage has been changed since. This is the text as it is now.'), 350);
		return () => {
			clearTimeout(timer);
			forget();
		};
	});
</script>

<svelte:document onselectionchange={look} />
<svelte:window
	onpointerdown={(e) => {
		pressing = e.pointerType === 'mouse';
		if (wanted) forget();
	}}
	onpointerup={() => ((pressing = false), look())}
	onclick={(e) => {
		// The address says so already, and following it again would do nothing.
		const link = (e.target as Element).closest?.('a');
		if (root && wanted && link && link.pathname === location.pathname && link.hash === location.hash) show(root, wanted);
	}}
	onscroll={() => chosen && !docked && look()}
/>

{#if chosen}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class={['bar', { docked }]} role="toolbar" tabindex="-1" aria-label="The words you selected" in:swap={{ y: docked ? 20 : 6 }} {@attach docked ? undefined : anchored(chosen.rect, 'above')} onpointerdown={(e) => e.preventDefault()}>
		{#if long}<span>Select up to {LONGEST} characters</span>
		{:else}
			<button type="button" onclick={comment}><MessageSquareQuote size={17} />Comment</button>
			<button type="button" onclick={send}><Send size={16} />Send</button>
			<button type="button" onclick={copy}><Link2 size={17} />Copy link</button>
		{/if}
	</div>
{/if}

<style>
	.bar {
		position: fixed;
		z-index: 30;
		visibility: hidden;
		display: flex;
		align-items: center;
		padding: 0.25rem;
		border: 1px solid var(--rule);
		border-radius: 99px;
		background: var(--card);
		box-shadow: var(--shadow);
	}
	.docked {
		visibility: visible;
		inset: auto 0 calc(var(--tabbar-h) + var(--safe-bottom) + 0.75rem);
		width: fit-content;
		margin-inline: auto;
	}
	button {
		display: inline-flex;
		align-items: center;
		gap: 0.4375rem;
		min-height: 2.25rem;
		padding-inline: 0.875rem;
		border-radius: 99px;
		font: 520 0.875rem var(--ui);
		white-space: nowrap;
		transition: background-color 0.15s;
	}
	.docked button {
		min-height: 2.75rem;
	}
	button:is(:hover, :focus-visible) {
		background: var(--btn);
	}
	button :global(svg) {
		color: var(--hint);
	}
	span {
		padding: 0.5rem 1rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
</style>
