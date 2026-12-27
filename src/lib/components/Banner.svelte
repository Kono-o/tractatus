<script lang="ts">
	import type { AuthorRef } from '$lib/api/schema';
	import type { Dye } from '$lib/dye';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import Marble from './Marble.svelte';

	/**
	 * The paper behind somebody's face. It is folded the way only theirs is, in the colours of their
	 * picture if they have one. When those change it begins where the face is, `from`.
	 */
	let { of, from = '4.5rem 100%' }: { of: Partial<AuthorRef>; from?: string } = $props();

	const seed = $derived(of.avatarSeed || of.userId || 'default');
	const dye = $derived(dyeOf(of.avatarUrl));
	/** Nothing yet while a picture's colours are being asked for, or it would be in the wrong ones first. Unless there was one before. */
	let last: { seed: string; dye: Dye | null } | undefined;
	const paper = $derived(dye === undefined ? (last?.seed === seed ? last : undefined) : (last = { seed, dye }));
</script>

<span class="banner">{#if paper}<Marble seed={paper.seed} dye={paper.dye} {from} />{/if}</span>

<style>
	.banner {
		display: block;
		height: 100%;
	}
</style>
