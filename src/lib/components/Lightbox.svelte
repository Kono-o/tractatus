<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { fade } from 'svelte/transition';
	import { modal } from '$lib/modal';
	import { outOf } from '$lib/motion';

	/** One picture, as large as the screen allows. It grows out of the page and goes back to where it was. */
	let { src, alt, from, onclose }: { src: string; alt: string; from?: HTMLElement; onclose: () => void } = $props();
	/** Its own place is empty for as long as it is up here. */
	$effect(() => {
		from?.classList.add('lifted');
		return () => from?.classList.remove('lifted');
	});
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog {@attach modal(() => onclose())} aria-label={alt || 'Picture'} oncancel={(e) => (e.preventDefault(), onclose())} onclick={onclose}>
	<div class="dark" transition:fade|global={{ duration: 260 }}></div>
	<img {src} {alt} width={from instanceof HTMLImageElement ? from.naturalWidth : undefined} height={from instanceof HTMLImageElement ? from.naturalHeight : undefined} in:outOf|global={{ place: () => from, duration: 480 }} out:outOf|global={{ place: () => from, duration: 320 }} />
	<button type="button" class="iconbtn" aria-label="Close" onclick={onclose} transition:fade|global={{ duration: 160 }}><X size={20} /></button>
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
		overflow: clip;
		cursor: zoom-out;
	}
	dialog::backdrop {
		background: none;
	}
	dialog:is([open], :popover-open) {
		display: grid;
		place-items: center;
	}
	.dark {
		position: absolute;
		inset: 0;
		background: var(--bg);
	}
	img {
		position: relative;
		width: auto;
		height: auto;
		max-width: 100vw;
		max-height: 100dvh;
		object-fit: contain;
		touch-action: pinch-zoom;
	}
	button {
		position: absolute;
		top: calc(0.75rem + var(--safe-top));
		right: 0.75rem;
		background: var(--bg);
	}
</style>
