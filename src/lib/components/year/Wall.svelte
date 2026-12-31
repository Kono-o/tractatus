<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import { calendar } from '$lib/slides';
	import Drawn from './Drawn.svelte';

	/** The year on the wall, with the days they were here inked in. The months stand as they fill the place best. */
	let { y, inks }: { y: Year; inks: readonly string[] } = $props();
	let [w, h] = $state([0, 0]);
	const ways = $derived([2, 3, 4, 6].map((across) => calendar(y, inks, across)));
	const thing = $derived(w && h ? [...ways].sort((a, b) => Math.min(w / b.w, h / b.h) - Math.min(w / a.w, h / a.h))[0] : null);
</script>

<div class="wall" bind:clientWidth={w} bind:clientHeight={h}>{#if thing}<div class="sheet" style:width="{Math.min(w, ((h - 12) * thing.w) / thing.h)}px"><Drawn {thing} /></div>{/if}</div>

<style>
	.wall {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
	}
	.sheet {
		transform-origin: 50% 0;
		animation: rise-in 0.8s 0.2s var(--ease) backwards, hang 6s ease-in-out infinite alternate;
	}
	@keyframes hang {
		from {
			rotate: -0.7deg;
		}
		to {
			rotate: 0.7deg;
		}
	}
</style>
