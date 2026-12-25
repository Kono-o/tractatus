<script lang="ts">
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import { auth } from '$lib/api/auth.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';

	/** Keeps an essay for later. */
	let { id, title, size = 17 }: { id: string; title: string; size?: number } = $props();
	const on = $derived(social.saved(id));
</script>

<button
	type="button"
	class="bookmark iconbtn"
	aria-pressed={on}
	aria-label="Save {title}"
	title={on ? 'Saved' : 'Save for later'}
	onclick={() => dialogs.requireSignIn(auth.signedIn, 'Sign in to save essays for later.') && void social.setSaved(id, !on)}><Bookmark {size} strokeWidth={1.75} fill={on ? 'currentColor' : 'none'} /></button
>

<style>
	button :global(svg) {
		transition: fill 0.2s, color 0.2s, scale 0.35s var(--spring);
	}
	button:hover :global(svg) {
		scale: 1.12;
	}
	[aria-pressed='true'],
	[aria-pressed='true']:hover {
		color: var(--lilac);
	}
</style>
