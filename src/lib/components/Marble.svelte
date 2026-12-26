<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import type { Dye } from '$lib/dye';
	import { marble } from '$lib/marble';
	import { hang } from '$lib/sheets';

	/**
	 * Someone's sheet, filling whatever it is put in: petals or silk, out of focus, with a breath of
	 * grain and a faint field of cells. A face and a banner are cut from the same square, and all of them
	 * are at the same moment. `dye` is for colours that are not the seed's own.
	 */
	let { seed, dye }: { seed: string; dye?: Dye | null } = $props();
	/** As words, which are the same whenever the colours are. */
	const inks = $derived(dye?.join());
	const wash = $derived(marble(seed, inks?.split(',')).wash);
	let drawn = $state(false);

	const hung: Attachment<HTMLElement> = (frame) => hang(frame, { seed, dye: inks?.split(',') }, () => (drawn = true));
</script>

<span class={['sheet', { drawn }]} aria-hidden="true" style:background={wash} {@attach hung}></span>

<style>
	.sheet {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		overflow: hidden;
	}
	.sheet :global(canvas) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	/* The one on top comes and goes over the other. Both are kept by the graphics card, so nothing around them has to be drawn again. */
	.sheet :global(canvas) {
		will-change: opacity;
	}
	/* Nothing of the stand-in is left to show at the edge of a round frame. */
	.drawn {
		background: none !important;
	}
</style>
