<script lang="ts">
	import { EMBLEMS, type ThinkerId } from '$lib/year';

	/** Drawn with one line, as if by hand. */
	let { of, delay = 0, still = false }: { of: ThinkerId; delay?: number; still?: boolean } = $props();
	const lines = $derived(EMBLEMS[of].split(/(?=M)/));
</script>

<svg viewBox="0 0 48 48" class={{ still }} fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
	{#each lines as d, i (i)}<path {d} pathLength="1" style:animation-delay="{delay + i * 110}ms" />{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
	}
	svg:not(.still) path {
		stroke-dasharray: 1.01;
		animation: line 0.9s cubic-bezier(0.5, 0, 0.3, 1) backwards;
	}
	@keyframes line {
		from {
			stroke-dashoffset: 1.02;
			stroke-opacity: 0;
		}
		10% {
			stroke-opacity: 1;
		}
	}
</style>
