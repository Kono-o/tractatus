<script lang="ts">
	import { onMount } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion, Tween } from 'svelte/motion';

	/** A number that counts up to where it belongs. The room it will need is there from the start. */
	let { to, delay = 0, duration = 1500 }: { to: number; delay?: number; duration?: number } = $props();
	const shown = new Tween(0);
	const say = (n: number) => Math.round(n).toLocaleString('en-GB');
	onMount(() => void shown.set(to, prefersReducedMotion.current ? { duration: 0 } : { delay, duration, easing: (t) => cubicOut(cubicOut(t)) }));
	$effect(() => {
		if (shown.target && shown.target !== to) void shown.set(to, { duration: prefersReducedMotion.current ? 0 : 600, easing: cubicOut });
	});
</script>

<span class="counter"><span class="room">{say(to)}</span><span aria-hidden="true">{say(shown.current)}</span></span>

<style>
	.counter {
		display: grid;
		justify-items: start;
		font-variant-numeric: lining-nums tabular-nums;
	}
	.counter > span {
		grid-area: 1 / 1;
	}
	/* For a screen reader it is this one that counts. */
	.room {
		opacity: 0;
	}
</style>
