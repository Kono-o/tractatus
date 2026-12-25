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
<div class="action-menu" id="create-menu" popover bind:this={menu} ontoggle={(e) => (open = e.newState === 'open')} onclick={() => menu?.hidePopover()}>
	<button type="button" onclick={() => dialogs.pickAndLog(auth.signedIn)}><Star size={17} /><span>Log a book<small>Rate and review what you finished</small></span></button>
	<button type="button" onclick={() => dialogs.pickAndLog(auth.signedIn, true)}><BookOpen size={17} /><span>Start reading<small>Keep your place as you go</small></span></button>
	<a href="/write/new"><PenLine size={17} /><span>Write an essay<small>Private until you publish</small></span></a>
	<a href="/lists/new"><ListPlus size={17} /><span>Make a list<small>Books that belong together</small></span></a>
</div>
<button type="button" class={["plus", { open }]} popovertarget="create-menu" aria-label="Create"><Plus size={18} /><span>Create</span></button>

<style>
	.plus {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.375rem;
		height: 2.125rem;
		padding: 0 0.875rem;
		margin-right: 0.375rem;
		font: 500 0.8125rem var(--ui);
		border-radius: var(--radius);
		background: var(--ink);
		color: var(--bg);
		anchor-name: --create;
	}
	.plus :global(svg) { transition: rotate 0.2s var(--ease); }
	.open :global(svg) { rotate: 45deg; }
	[popover] {
		top: var(--menu-top);
		right: var(--edge);
		width: min(18rem, calc(100vw - 2 * var(--pad)));
	}
	[popover] > * { padding-block: 0.75rem; }
	small {
		display: block;
		margin-top: 0.125rem;
		font: 400 0.75rem/1.4 var(--ui);
		color: var(--hint);
	}
	@media (min-width: 900px) {
		.plus:hover { background: var(--ink-hover); }
		[popover] { position-anchor: --create; right: anchor(right); }
	}
	@media (max-width: 899px) {
		.plus { display: none; }
		[popover] {
			--offset: calc(var(--tabbar-h) + var(--safe-bottom) + 0.5rem);
			inset: auto 0 var(--offset);
			margin-inline: auto;
			width: min(23rem, calc(100vw - 2 * var(--pad)));
			max-height: calc(100dvh - var(--offset) - var(--safe-top) - 0.5rem);
		}
		[popover]:popover-open { display: flex; flex-direction: column-reverse; }
		[popover] > * { flex: none; }
	}
</style>
