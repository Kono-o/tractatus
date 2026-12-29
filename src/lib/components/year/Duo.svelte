<script lang="ts">
	import { duotone } from '$lib/poster';

	/** A photograph in two inks. It fills the place it is in. */
	let { src, ink }: { src: string; ink: string } = $props();
	const [dark, light] = $derived(duotone(ink));
</script>

<span style:--dark={dark} style:--light={light}><img {src} alt="" /></span>

<style>
	span {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		background: var(--light);
		overflow: hidden;
		isolation: isolate;
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 50% 0;
		filter: grayscale(1) contrast(1.18);
		mix-blend-mode: multiply;
	}
	span::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--dark);
		mix-blend-mode: screen;
	}
</style>
