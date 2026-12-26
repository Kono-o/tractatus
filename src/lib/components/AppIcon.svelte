<script lang="ts">
	import type { IconId } from '$lib/icons';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { theme } from '$lib/stores/theme.svelte';

	/** The app as it is on a home screen. The very picture, so that it is known again there: the one that was chosen, or else `icon`. */
	let { icon, size = '2.75rem' }: { icon?: IconId; size?: string } = $props();
	const shown = $derived(icon ?? (prefs.icon !== 'match' ? prefs.icon : theme.light ? 'light' : 'dark'));
</script>

<img src="/icons/{shown}.jpg" alt="" width="168" height="168" draggable="false" style:width={size} />

<style>
	img {
		display: block;
		flex: none;
		height: auto;
		aspect-ratio: 1;
		border-radius: 22%;
		/* Or black on black, and paper on paper, would have no edge. */
		outline: 1px solid color-mix(in srgb, var(--ink) 12%, transparent);
		outline-offset: -1px;
		user-select: none;
	}
</style>
