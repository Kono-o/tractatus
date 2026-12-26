<script lang="ts">
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import type { ShelfWrite } from '$lib/api/mutations';
	import { auth } from '$lib/api/auth.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import { buzz, shelve } from '$lib/touch';

	let { book, icon = false }: { book: ShelfWrite; icon?: boolean } = $props();
	const on = $derived(shelf.has(book.bookId));
	let button = $state<HTMLElement>();

	function toggle() {
		if (!dialogs.requireSignIn(auth.signedIn, 'Sign in to keep a shelf of books to read.')) return;
		if (on) buzz('tick');
		else shelve(button);
		void shelf.toggle(book);
	}
</script>

<button
	type="button"
	bind:this={button}
	class={['bookmark', icon ? 'iconbtn' : 'btn']}
	aria-pressed={on}
	aria-label={icon ? `${on ? 'Remove from' : 'Add to'} shelf: ${book.title}` : undefined}
	title={on ? 'On your shelf' : 'Add to shelf'}
	onclick={toggle}
>
	<Bookmark size={16}><path class="tick" d="m9 10 2 2 4-4" /></Bookmark>
	{#if !icon}{on ? 'On your shelf' : 'Want to read'}{/if}
</button>

<style>
	button :global(svg) {
		transition: scale 0.35s var(--spring), color 0.2s, filter 0.4s;
	}
	/* Drawn when it is kept, and taken back when it is not. */
	.tick {
		stroke-dasharray: 9;
		stroke-dashoffset: 9;
		opacity: 0;
		transition: stroke-dashoffset 0.35s var(--ease) 0.12s, opacity 0.1s 0.12s;
	}
	[aria-pressed='true'] .tick {
		stroke-dashoffset: 0;
		opacity: 1;
	}
	button:hover :global(svg) {
		scale: 1.12;
	}
	[aria-pressed='true'] :global(svg) {
		color: var(--sage);
		filter: drop-shadow(0 0 5px color-mix(in srgb, var(--sage) 45%, transparent));
	}
</style>
