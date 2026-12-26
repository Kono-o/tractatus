<script lang="ts">
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import { auth } from '$lib/api/auth.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { buzz } from '$lib/touch';

	/** Keeps an essay for later. */
	let { id, title, size = 17 }: { id: string; title: string; size?: number } = $props();
	const on = $derived(social.saved(id));

	function toggle() {
		if (!dialogs.requireSignIn(auth.signedIn, 'Sign in to save essays for later.')) return;
		buzz(on ? 'tick' : 'tap');
		void social.setSaved(id, !on);
	}
</script>

<button type="button" class="bookmark iconbtn" aria-pressed={on} aria-label="Save {title}" title={on ? 'Saved' : 'Save for later'} onclick={toggle}>
	<span><Bookmark {size} strokeWidth={1.75} /><i><Bookmark {size} strokeWidth={1.75} fill="currentColor" /></i></span>
</button>

<style>
	button {
		transition: color 0.2s, background-color 0.2s, scale 0.2s var(--ease);
	}
	span {
		position: relative;
		display: grid;
		transition: scale 0.35s var(--spring);
	}
	/* The ribbon is let down from the top, not switched on. */
	i {
		position: absolute;
		inset: 0;
		clip-path: inset(-10% -10% 110%);
		transition: clip-path 0.3s var(--ease), filter 0.4s;
	}
	button:hover span {
		scale: 1.12;
	}
	[aria-pressed='true'],
	[aria-pressed='true']:hover {
		color: var(--lilac);
	}
	[aria-pressed='true'] i {
		clip-path: inset(-10%);
		filter: drop-shadow(0 0 5px color-mix(in srgb, var(--lilac) 50%, transparent));
		transition-duration: 0.45s;
	}
</style>
