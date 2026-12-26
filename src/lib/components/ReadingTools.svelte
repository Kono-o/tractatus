<script lang="ts">
	import AArrowDown from '@lucide/svelte/icons/a-arrow-down';
	import AArrowUp from '@lucide/svelte/icons/a-arrow-up';
	import { prefs, SIZES } from '$lib/stores/prefs.svelte';

	/** The size of the text, remembered on this device. */
	const at = $derived(SIZES.indexOf(prefs.reading));
	const step = (by: number) => prefs.set({ reading: SIZES[at + by] });
</script>

<button type="button" class="iconbtn" aria-label="Smaller text" disabled={at === 0} onclick={() => step(-1)}><AArrowDown size={17} strokeWidth={1.75} /></button>
<button type="button" class="iconbtn" aria-label="Larger text" disabled={at === SIZES.length - 1} onclick={() => step(1)}><AArrowUp size={17} strokeWidth={1.75} /></button>

<style>
	button:disabled {
		opacity: 0.35;
	}
</style>
