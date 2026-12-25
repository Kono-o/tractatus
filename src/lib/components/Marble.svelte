<script lang="ts">
	import { marble } from '$lib/marble';
	import { matrix } from '$lib/matrix';

	/**
	 * Someone's sheet, filling whatever it is put in: petals or silk, out of focus, with a breath of
	 * grain and a faint field of cells. `ratio` is width over height; `across` is how many cells that
	 * height holds, fewer the smaller it is shown.
	 */
	let { seed, ratio = 1, across = 18 }: { seed: string; ratio?: number; across?: number } = $props();
	const id = $props.id();
	const sheet = $derived(marble(seed, { ratio }));
	const cells = $derived(matrix(seed, { ratio, across }));
	const viewBox = $derived(`0 0 ${100 * ratio} 100`);
</script>

<span class="sheet" aria-hidden="true" style:background-color={sheet.ground}>
	<svg class="inks" {viewBox} preserveAspectRatio="xMidYMid slice"><!-- Only numbers and our own colours. -->{@html sheet.draw(`${id}-`)}</svg>
	<svg class="cells" {viewBox} preserveAspectRatio="xMidYMid slice">{@html cells.draw(`${id}+`)}</svg>
</span>

<style>
	.sheet {
		container-type: size;
		position: relative;
		isolation: isolate;
		display: block;
		width: 100%;
		height: 100%;
		overflow: hidden;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	/* Larger than its frame, so that no pale edge is blurred into view. */
	.inks {
		inset: -6%;
		width: 112%;
		max-width: none;
		height: 112%;
		filter: blur(4.2cqh);
	}
	.cells {
		mix-blend-mode: overlay;
	}
	.sheet::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--grain);
		mix-blend-mode: overlay;
		opacity: 0.16;
	}
</style>
