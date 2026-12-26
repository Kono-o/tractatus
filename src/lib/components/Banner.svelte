<script lang="ts">
	import type { AuthorRef } from '$lib/api/schema';
	import { pour, stay } from '$lib/motion';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import Marble from './Marble.svelte';

	/**
	 * The paper behind somebody's face. It is folded the way only theirs is, in the colours of their
	 * picture if they have one. When those change they run out over the old ones from where the face is, `from`.
	 */
	let { of, large, from = '4.5rem 100%' }: { of: Partial<AuthorRef>; large?: boolean; from?: string } = $props();

	const seed = $derived(of.avatarSeed || of.userId || 'default');
	const dye = $derived(dyeOf(of.avatarUrl));
	/** Nothing yet while a picture's colours are being asked for, or it would be in the wrong ones first. */
	const sheets = $derived(dye === undefined ? [] : [{ seed, dye, name: `${seed} ${dye ?? ''}` }]);
</script>

<span class="banner">
	{#each sheets as { seed, dye, name } (name)}<span in:pour={{ duration: 1100, at: from }} out:stay={{ duration: 1100 }}><Marble {seed} {dye} {large} /></span>{/each}
</span>

<style>
	span {
		display: block;
		height: 100%;
	}
	.banner {
		position: relative;
	}
	.banner > span {
		position: absolute;
		inset: 0;
	}
</style>
