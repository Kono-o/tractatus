<script lang="ts">
	import type { Snippet } from 'svelte';
	import X from '@lucide/svelte/icons/x';
	import type { Lit } from '$lib/light';
	import { modal } from '$lib/modal';
	import { come, leave } from '$lib/motion';
	import { pageSky } from '$lib/sky';
	import Grow from './Grow.svelte';
	import Light from './Light.svelte';

	/**
	 * A dialog over the page. A centred card on wide screens, a bottom sheet on narrow ones. A little of
	 * the page's light falls on it, or the light of what it is about.
	 */
	let {
		title,
		onclose,
		wide = false,
		lit,
		children,
		footer
	}: { title: string; onclose: () => void; wide?: boolean; lit?: Lit; children: Snippet; footer?: Snippet } = $props();

	/** The colour of the card, --card, which the light has to end in. */
	const CARD = { dark: [14 / 255, 14 / 255, 16 / 255], light: [1, 1, 1] };
	const glow = $derived(lit ?? { mood: pageSky.mood, strength: 0.42 });

	/** What is in it comes up a little after the sheet, once that is open and can be measured. */
	const follow = (body: HTMLElement) => queueMicrotask(() => come(body, { y: 18, gap: 38, delay: 70, duration: 460, seen: false }));

	let pressedOnBackdrop = false;
	/** How far the sheet has been pulled down on a phone. */
	let pulled = $state(0);
	let pull: { y: number; at: number } | null = null;

	function endPull(event: PointerEvent) {
		if (!pull) return;
		const speed = pulled / Math.max(1, event.timeStamp - pull.at);
		pull = null;
		const away = event.type === 'pointerup' && (pulled > 120 || (pulled > 24 && speed > 0.5));
		// It springs back either way: whoever owns the sheet may ask before letting it go.
		pulled = 0;
		if (away) onclose();
	}
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
	{@attach modal(() => onclose())}
	class={{ wide }}
	aria-label={title}
	oncancel={(e) => {
		// The parent owns whether this is open. Without this, a refused close would desync.
		if (e.target !== e.currentTarget) return;
		e.preventDefault();
		onclose();
	}}
	onpointerdown={(e) => (pressedOnBackdrop = e.target === e.currentTarget)}
	onclick={(e) => {
		// Selecting text and releasing outside is not a request to close.
		if (pressedOnBackdrop && e.target === e.currentTarget) onclose();
	}}
>
	<div class={["panel", { held: pulled > 0 }]} style:translate={pulled ? `0 ${pulled}px` : undefined} out:leave|global>
		<div class="glow"><Light lit={glow} ground={CARD} /></div>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<header
			onpointerdown={(e) => {
				if (e.pointerType === 'mouse' || innerWidth >= 640 || (e.target as HTMLElement).closest('button')) return;
				pull = { y: e.clientY, at: e.timeStamp };
				e.currentTarget.setPointerCapture(e.pointerId);
			}}
			onpointermove={(e) => pull && (pulled = Math.max(0, e.clientY - pull.y))}
			onpointerup={endPull}
			onpointercancel={endPull}
		>
			<h2>{title}</h2>
			<button type="button" class="iconbtn" aria-label="Close" onclick={onclose}><X size={18} /></button>
		</header>
		<div class="body" {@attach follow}><Grow>{@render children()}</Grow></div>
		{#if footer}<footer>{@render footer()}</footer>{/if}
	</div>
</dialog>

<style>
	dialog {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		background: none;
		color: var(--ink);
		overflow: hidden;
	}
	dialog:is([open], :popover-open) {
		display: grid;
		align-items: end;
		justify-items: center;
	}
	dialog::backdrop {
		background: var(--veil);
		animation: fade 0.25s;
	}
	dialog:popover-open::backdrop {
		animation: fade-out 0.2s both;
	}
	.panel {
		position: relative;
		isolation: isolate;
		display: flex;
		flex-direction: column;
		width: 100%;
		min-width: 0;
		max-height: calc(100dvh - var(--safe-top) - 2rem);
		background: var(--card);
		border-radius: 1.625rem 1.625rem 0 0;
		box-shadow: inset 0 1px 0 var(--rule), var(--shadow);
		animation: rise 0.42s var(--ease);
		transition: translate 0.25s var(--ease);
	}
	.glow {
		position: absolute;
		inset: 0 0 auto;
		z-index: -1;
		height: 13rem;
		border-radius: inherit;
		overflow: hidden;
		pointer-events: none;
	}
	.glow :global(.light) {
		height: 100%;
	}
	/* The edge of the card catches some of it. */
	.glow::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 1px 0 var(--feed-rule);
	}
	.held {
		transition: none;
	}
	header {
		position: relative;
		touch-action: none;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.5rem 0.75rem 0 1.5rem;
	}
	h2 {
		font-size: 1.3125rem;
		letter-spacing: -0.018em;
	}
	header::before {
		content: '';
		position: absolute;
		top: 0.4375rem;
		left: calc(50% - 1.125rem);
		width: 2.25rem;
		height: 0.25rem;
		border-radius: 2px;
		background: var(--feed-rule);
	}
	header {
		padding-top: 0.875rem;
	}
	.body {
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 0.625rem 1.5rem 0.5rem;
	}
	.body:last-child {
		padding-bottom: calc(1.25rem + var(--safe-bottom));
	}
	footer {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.5rem;
		padding: 0.625rem 1.5rem calc(0.75rem + var(--safe-bottom));
	}
	@media (max-width: 639px) {
		.body, footer { padding-inline: var(--pad); }
		header { padding-left: var(--pad); }
	}
	@media (min-width: 640px) {
		header {
			padding-top: 1rem;
			padding-right: 1rem;
			touch-action: auto;
		}
		header::before {
			display: none;
		}
		dialog:is([open], :popover-open) {
			align-items: center;
			padding: 2rem;
		}
		.panel {
			max-width: 27rem;
			max-height: calc(100dvh - 4rem);
			border-radius: 1.5rem;
			box-shadow: inset 0 0 0 1px var(--rule), var(--shadow);
			animation-name: pop;
		}
		.wide .panel {
			max-width: 38rem;
		}
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	@keyframes rise {
		from {
			transform: translateY(100%);
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(10px) scale(0.98);
		}
	}
</style>
