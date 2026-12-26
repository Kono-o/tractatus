<script lang="ts">
	import { STROKE } from '$lib/eye';
	import { MOODS } from '$lib/light';
	import Eye, { type Mood, type Reaction } from './Eye.svelte';
	import Light from './Light.svelte';
	import Pieces from './Pieces.svelte';

	/**
	 * The app's icon, awake: the eye in the light, which comes in as far as it is open. `pieces` is how
	 * much of something has been fetched. The eye can be `watching` something under it, 0 at the left
	 * and 1 at the right.
	 */
	let { open, mood = 'still', pieces, watching }: { open: number; mood?: Mood; pieces?: number; watching?: number } = $props();
	let eye: Eye;
	export const react = (reaction: Reaction): void => eye.react(reaction);

	/** To the sides it is further away, so there the eye turns down less. */
	const look = $derived.by(() => {
		if (watching === undefined) return;
		const x = watching * 2 - 1;
		return { x: x * 3, y: 1.75 - 0.6 * x * x };
	});
</script>

<div class="waking" aria-hidden="true">
	<Light night lit={{ mood: MOODS.dusk, strength: 0.55 + 0.6 * open }} busy={pieces !== undefined && pieces > 0 && pieces < 1} />
	{#if pieces !== undefined}<Pieces done={pieces} />{/if}
	<div class="eye"><Eye bind:this={eye} {open} from={0} {mood} {look} lively={look !== undefined || open === 1} size={104} stroke={STROKE * 0.8} /></div>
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
	.waking > :global(.light) {
		height: 100%;
	}
	.eye {
		position: relative;
	}
</style>
