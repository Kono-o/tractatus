<script lang="ts">
	import { marble } from '$lib/marble';

	/** Someone's endpaper, filling whatever it is put in. `ratio` is width over height. */
	let { seed, ratio = 1, detail = 48 }: { seed: string; ratio?: number; detail?: number } = $props();
	const sheet = $derived(marble(seed, { ratio, detail }));
</script>

<svg viewBox="0 0 {100 * ratio} 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style:background={sheet.ground}>
	{#each sheet.inks as { d, fill }, i (i)}<path {d} {fill} />{/each}
</svg>

<style>
	svg {
		width: 100%;
		height: 100%;
	}
</style>
