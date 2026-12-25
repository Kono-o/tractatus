<script lang="ts">
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import BookmarkCheck from '@lucide/svelte/icons/bookmark-check';
	import type { ShelfWrite } from '$lib/api/mutations';
	import { auth } from '$lib/api/auth.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';

	let { book, icon = false }: { book: ShelfWrite; icon?: boolean } = $props();
	const on = $derived(shelf.has(book.bookId));

	function toggle() {
		if (dialogs.requireSignIn(auth.signedIn, 'Sign in to keep a shelf of books to read.')) void shelf.toggle(book);
	}
</script>

<button
	type="button"
	class={['bookmark', icon ? 'iconbtn' : 'btn']}
	aria-pressed={on}
	aria-label={icon ? `${on ? 'Remove from' : 'Add to'} shelf: ${book.title}` : undefined}
	title={on ? 'On your shelf' : 'Add to shelf'}
	onclick={toggle}
>
	{#if on}<BookmarkCheck size={16} />{:else}<Bookmark size={16} />{/if}
	{#if !icon}{on ? 'On your shelf' : 'Want to read'}{/if}
</button>

<style>
	button :global(svg) {
		transition: scale 0.35s var(--spring);
	}
	button:hover :global(svg) {
		scale: 1.12;
	}
	[aria-pressed='true'] :global(svg) {
		color: var(--sage);
	}
</style>
