<script lang="ts">
	import { STROKE } from '$lib/eye';
	import Eye, { type Mood, type Reaction } from './Eye.svelte';
	import Pieces from './Pieces.svelte';

	/** The eye in the app's own light, which comes in as far as it is open. `pieces` is how much of something has been fetched. */
	let { open, mood = 'still', pieces }: { open: number; mood?: Mood; pieces?: number } = $props();
	let eye: Eye;
	export const react = (reaction: Reaction): void => eye.react(reaction);
</script>

<div class="waking" style:--wide={open} aria-hidden="true">
	<i></i><i></i><i></i>
	{#if pieces !== undefined}<Pieces done={pieces} />{/if}
	<div class="eye"><Eye bind:this={eye} {open} from={0} {mood} lively={open === 1} size={104} stroke={STROKE * 0.8} /></div>
</div>

<style>
	.waking {
		position: relative;
		isolation: isolate;
		display: grid;
		place-items: center;
		height: 11rem;
		overflow: hidden;
		border-radius: 1.25rem;
		background: #000;
		color: #fff;
	}
	.eye {
		position: relative;
	}
	/* The app's own light, coming in from the top as far as the eye is open. */
	i {
		position: absolute;
		z-index: -1;
		inset: -70% -15% auto;
		height: 150%;
		border-radius: 50%;
		filter: blur(26px);
		opacity: calc(0.35 + 0.65 * var(--wide));
		translate: 0 calc((1 - var(--wide)) * -46%);
		transition: opacity 0.9s var(--ease), translate 0.9s var(--ease);
	}
	i:nth-child(1) {
		background: radial-gradient(closest-side, #2450e0 55%, transparent);
	}
	i:nth-child(2) {
		inset-inline: 8% -12%;
		height: 122%;
		background: radial-gradient(closest-side, #a45fd8 50%, transparent);
		animation: sway 9s ease-in-out infinite alternate;
	}
	i:nth-child(3) {
		inset-inline: 26% -4%;
		height: 96%;
		background: radial-gradient(closest-side, #f58a5c 45%, transparent);
		animation: sway 7s -3s ease-in-out infinite alternate-reverse;
	}
	.waking::after {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0;
		background: var(--grain);
		mix-blend-mode: overlay;
		opacity: 0.28;
	}
	@keyframes sway {
		from { transform: translateX(-7%); }
		to { transform: translateX(7%); }
	}
</style>
