<script lang="ts">
	import type { Snippet } from 'svelte';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';

	/** The "…" button and what it opens. Children are links and buttons; `.danger` marks the grave ones. */
	let { label, size = 18, children }: { label: string; size?: number; children: Snippet } = $props();
	const id = $props.id();
</script>

<button type="button" class="iconbtn" popovertarget="menu-{id}" style:anchor-name="--m-{id}" aria-label={label}><Ellipsis {size} /></button>
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="action-menu" id="menu-{id}" popover style:position-anchor="--m-{id}" onclick={(e) => e.currentTarget.hidePopover()}>{@render children()}</div>

<style>
	[popover] {
		position: fixed;
		inset: auto;
		top: anchor(bottom);
		--menu-width: min(13rem, calc(100vw - 2 * var(--pad)));
		right: clamp(var(--pad), anchor(right), calc(100vw - var(--menu-width) - var(--pad)));
		position-try-fallbacks: flip-block;
		width: var(--menu-width);
	}
	/* Browsers without anchor positioning get it in the middle of the screen. */
	@supports not (top: anchor(bottom)) {
		[popover] {
			inset: 0;
			margin: auto;
			height: fit-content;
		}
	}
</style>
