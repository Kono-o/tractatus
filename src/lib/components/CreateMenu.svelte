<script lang="ts">
	import BookOpen from '@lucide/svelte/icons/book-open';
	import ListPlus from '@lucide/svelte/icons/list-plus';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import Plus from '@lucide/svelte/icons/plus';
	import Star from '@lucide/svelte/icons/star';
	import { auth } from '$lib/api/auth.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';

	/** Everything there is to make, one tap from any main page. */
	let menu = $state<HTMLElement>();
	let open = $state(false);
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="action-menu" id="create-menu" popover bind:this={menu} ontoggle={(e) => (open = e.newState === 'open')} onclick={() => menu?.hidePopover?.()}>
	<button type="button" data-hue="butter" onclick={() => dialogs.pickAndLog(auth.signedIn)}><Star size={22} strokeWidth={1.6} /><b>Log a book</b><small>Rate and review it</small></button>
	<button type="button" data-hue="sky" onclick={() => dialogs.pickAndLog(auth.signedIn, true)}><BookOpen size={22} strokeWidth={1.6} /><b>Start reading</b><small>Keep your place</small></button>
	<a href="/write/new" data-hue="lilac"><PenLine size={22} strokeWidth={1.6} /><b>Write an essay</b><small>Private until published</small></a>
	<a href="/lists/new" data-hue="apricot"><ListPlus size={22} strokeWidth={1.6} /><b>Make a list</b><small>Books that belong together</small></a>
</div>
<button type="button" class={["plus", { open }]} popovertarget="create-menu" aria-label="Create"><Plus size={17} /><span>Create</span></button>

<style>
	.plus {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.375rem;
		height: 2.25rem;
		padding: 0 1rem 0 0.8125rem;
		margin-inline: 0.125rem 0.375rem;
		font: 540 0.875rem var(--ui);
		border-radius: 99px;
		background: var(--accent);
		color: var(--bg);
		anchor-name: --create;
		transition: background-color 0.2s, scale 0.2s var(--ease);
	}
	.plus:active { scale: 0.96; }
	.plus :global(svg) { transition: rotate 0.4s var(--spring); }
	.open :global(svg) { rotate: 135deg; }
	/* Four cards, each in the colour of the place the thing will live. */
	[popover] {
		top: var(--menu-top);
		right: var(--edge);
		width: min(23rem, calc(100vw - 2 * var(--pad)));
		padding: 0.5rem;
	}
	[popover]:popover-open {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
	[popover] > * {
		position: relative;
		overflow: hidden;
		display: grid;
		align-content: start;
		gap: 0;
		padding: 1rem 0.875rem 0.875rem;
		border-radius: 0.875rem;
		isolation: isolate;
		background: var(--tint);
		transition: box-shadow 0.3s, scale 0.25s var(--ease);
	}
	/* Each has a small lamp of its own behind the icon. */
	[popover] > *::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: -4.5rem auto auto -5.25rem;
		width: 14rem;
		height: 12rem;
		background: radial-gradient(closest-side, color-mix(in srgb, var(--hue) 28%, transparent), transparent);
		animation: lamp 4.5s ease-in-out infinite alternate;
	}
	[popover] > :nth-child(even)::before { animation-delay: -2.2s; }
	@keyframes lamp {
		to { transform: translate(1.75rem, 0.75rem) scale(1.15); opacity: 0.7; }
	}
	[popover] > :is(:hover, :focus-visible) { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--hue) 45%, transparent), 0 10px 34px -14px var(--hue); }
	[popover] > :active { scale: 0.97; }
	[popover] > * > :global(svg),
	[popover] > :hover > :global(svg) {
		margin-bottom: 1.25rem;
		color: var(--hue);
		transition: transform 0.45s var(--spring);
	}
	[popover] > :hover > :global(svg) { transform: translateY(-3px) rotate(-8deg) scale(1.1); }
	/* They come up one after the other, and each icon does its one thing. */
	@media (prefers-reduced-motion: no-preference) {
		[popover]:popover-open > * { animation: deal 0.5s var(--ease) backwards; }
		[popover]:popover-open > * > :global(svg) { animation: var(--does) 0.75s 0.18s var(--ease) backwards; }
		[popover]:popover-open > :nth-child(2) { animation-delay: 45ms; }
		[popover]:popover-open > :nth-child(3) { animation-delay: 90ms; }
		[popover]:popover-open > :nth-child(4) { animation-delay: 135ms; }
		[popover]:popover-open > :nth-child(2) > :global(svg) { animation-delay: 0.24s; }
		[popover]:popover-open > :nth-child(3) > :global(svg) { animation-delay: 0.3s; }
		[popover]:popover-open > :nth-child(4) > :global(svg) { animation-delay: 0.36s; }
	}
	@keyframes deal {
		from { opacity: 0; translate: 0 16px; scale: 0.94; }
	}
	b { font: 540 0.9375rem/1.3 var(--ui); }
	small {
		margin-top: 0.125rem;
		font: 400 0.8125rem/1.35 var(--ui);
		color: var(--muted);
	}
	@media (min-width: 900px) {
		.plus:hover { background: var(--ink-hover); }
		[popover] { position-anchor: --create; right: anchor(right); }
	}
	@media (max-width: 899px) {
		.plus { display: none; }
		[popover] {
			--offset: calc(var(--tabbar-h) + var(--safe-bottom) + 0.75rem);
			--from: bottom center;
			inset: auto 0 var(--offset);
			margin-inline: auto;
			width: min(25rem, calc(100vw - 2 * var(--pad)));
			max-height: calc(100dvh - var(--offset) - var(--safe-top) - 0.5rem);
		}
		[popover] { translate: 0 14px; }
		[popover]:popover-open { translate: 0 0; }
		@starting-style {
			[popover]:popover-open { translate: 0 14px; }
		}
	}
</style>
