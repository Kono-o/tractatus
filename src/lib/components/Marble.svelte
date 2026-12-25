<script lang="ts">
	import { marble } from '$lib/marble';
	import { matrix } from '$lib/matrix';

	/**
	 * Someone's sheet, filling whatever it is put in: inks run into each other, a little grain, and a
	 * faint field of cells. `ratio` is width over height; `across` is how many cells that height holds,
	 * fewer the smaller it is shown.
	 */
	let { seed, ratio = 1, across = 12 }: { seed: string; ratio?: number; across?: number } = $props();
	// Out of focus, a drop needs few points.
	const sheet = $derived(marble(seed, { ratio, detail: Math.round(12 + ratio * 6) }));
	const cells = $derived(matrix(seed, { ratio, across }));
	const viewBox = $derived(`0 0 ${100 * ratio} 100`);
</script>

<span class="sheet" aria-hidden="true" style:background-color={sheet.ground}>
	<svg class="inks" {viewBox} preserveAspectRatio="xMidYMid slice">{#each sheet.inks as { d, fill }, i (i)}<path {d} {fill} />{/each}</svg>
	<svg class="cells" {viewBox} preserveAspectRatio="xMidYMid slice"><path d={cells.light} /><path d={cells.bright} /><path d={cells.dark} /><path d={cells.gaps} /></svg>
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
		inset: -9%;
		width: 118%;
		height: 118%;
		filter: blur(7.5cqh) saturate(1.75);
	}
	.cells {
		mix-blend-mode: overlay;
		fill: #fff;
	}
	.cells path:nth-child(1) { opacity: 0.13; }
	.cells path:nth-child(2) { opacity: 0.26; }
	.cells path:nth-child(3) { opacity: 0.15; fill: #000; }
	.cells path:nth-child(4) {
		fill: none;
		stroke: #000;
		stroke-width: 0.7;
		opacity: 0.17;
		vector-effect: non-scaling-stroke;
	}
	.sheet::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--grain);
		mix-blend-mode: overlay;
		opacity: 0.3;
	}
</style>
