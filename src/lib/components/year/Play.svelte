<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import type { AuthorRef } from '$lib/api/schema';
	import { yearHref } from '$lib/links';
	import { quiet } from '$lib/marble';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import { tint } from '$lib/stores/tint.svelte';
	import Marble from '../Marble.svelte';

	/** The way into a year's slides, on the paper of whoever it is about. */
	let { year, reader, note = 'As slides you can share' }: { year: number; reader: Pick<AuthorRef, 'avatarSeed' | 'avatarUrl' | 'userId'>; note?: string } = $props();
</script>

<a class="play" href={yearHref(year)}>
	<span class="paper"><Marble seed={reader.avatarSeed || reader.userId} dye={tint.dye ?? dyeOf(reader.avatarUrl) ?? quiet(reader.avatarSeed || reader.userId)} /></span>
	<span class="words"><b>Your {year}</b><small>{note}</small></span>
	<i><Play size={20} fill="currentColor" /></i>
</a>

<style>
	.play {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 1.125rem 1.25rem;
		border-radius: 1.25rem;
		overflow: hidden;
		background: #000;
		color: #fff;
	}
	.paper {
		position: absolute;
		inset: 0;
		z-index: -1;
		filter: brightness(0.62) saturate(1.15);
		transition: scale 0.8s var(--ease);
	}
	.words {
		display: grid;
		gap: 0.25rem;
	}
	b {
		font: 430 2rem/1 var(--title);
		font-variant-numeric: lining-nums;
		letter-spacing: -0.035em;
	}
	small {
		font: 500 0.875rem/1.3 var(--ui);
	}
	i {
		display: grid;
		place-items: center;
		flex: none;
		width: 3.25rem;
		height: 3.25rem;
		padding-left: 0.1875rem;
		border-radius: 50%;
		background: #fff;
		color: #000;
		transition: scale 0.35s var(--spring);
	}
	.play:active i {
		scale: 0.92;
	}
	@media (hover: hover) {
		.play:hover .paper {
			scale: 1.05;
		}
		.play:hover i {
			scale: 1.06;
		}
	}
</style>
