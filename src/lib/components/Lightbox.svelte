<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { fade } from 'svelte/transition';
	import { modal } from '$lib/modal';

	/** One picture, as large as the screen allows. */
	let { src, alt, onclose }: { src: string; alt: string; onclose: () => void } = $props();
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog {@attach modal(() => onclose())} out:fade={{ duration: 160 }} aria-label={alt || 'Picture'} oncancel={(e) => (e.preventDefault(), onclose())} onclick={onclose}>
	<img {src} {alt} />
	<button type="button" class="iconbtn" aria-label="Close" onclick={onclose}><X size={20} /></button>
</dialog>

<style>
	dialog {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		background: var(--bg);
		cursor: zoom-out;
	}
	dialog:is([open], :popover-open) {
		display: grid;
		place-items: center;
		animation: fade-in 0.25s;
	}
	img {
		max-width: 100vw;
		max-height: 100dvh;
		object-fit: contain;
		touch-action: pinch-zoom;
		animation: grow 0.35s var(--ease);
	}
	@keyframes grow {
		from { scale: 0.96; }
	}
	button {
		position: absolute;
		top: calc(0.75rem + var(--safe-top));
		right: 0.75rem;
		background: var(--bg);
	}
</style>
