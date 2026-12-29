<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import { sealing } from '$lib/poster';
	import { cloth as dyed } from '$lib/slides';
	import { woven } from '$lib/texture';
	import cloth from '$lib/textures/cloth.png';
	import paper from '$lib/textures/paper.png';
	import Avatar from '../Avatar.svelte';
	import Field from './Field.svelte';

	/** Everyone who said something, around whoever said it most, or around the reader. */
	let { y, own, inks }: { y: Year; own: boolean; inks: readonly string[] } = $props();
	const closest = $derived(own ? y.people.closest : null);
	const n = $derived(Math.min(900, y.people.heard || y.people.followers));
	const few = $derived(n < 40);
	/** Hearts for likes, and for comments what somebody says is drawn in. */
	const parts = $derived.by(() => {
		const { likes, comments } = y.essays;
		const hearts = Math.round(n * (likes + comments ? likes / (likes + comments) : 1));
		return [{ n: hearts, ink: inks[1], shape: 'heart' as const }, { n: n - hearts, ink: inks[2], shape: 'word' as const }];
	});
</script>

<div class="company">
	<div class="round"><Field {parts} as="seeds" hole={few ? 0.6 : 0.34} lasts={2200} /></div>
	<div class={['middle', { few }]}><!-- eslint-disable-next-line svelte/no-at-html-tags -- one of our own drawings -->
		<svg viewBox="0 0 130 130" aria-hidden="true">{@html woven(sealing(dyed(inks[0])), { cloth, paper })}</svg><Avatar of={closest ?? y.reader} size={320} eager /></div>
	{#if closest}<p>You and <b>@{closest.username}</b> talked the most</p>{/if}
</div>

<style>
	.company {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		place-items: center;
		gap: 1rem;
	}
	.round,
	.middle {
		--all: min(100cqw, 100cqh - 2.75rem);
		grid-area: 1 / 1;
	}
	.round {
		width: var(--all);
		height: var(--all);
		animation: about 8s ease-in-out infinite alternate, breathe 5s ease-in-out infinite alternate;
	}
	.middle {
		width: calc(var(--all) * 0.23);
		position: relative;
		animation: pop 0.8s 0.2s var(--spring) backwards;
	}
	.middle.few {
		width: calc(var(--all) * 0.38);
	}
	.middle svg {
		position: absolute;
		inset: -17%;
		width: 134%;
		max-width: none;
		height: 134%;
		filter: drop-shadow(0 0.375rem 0.5rem rgb(0 0 0 / 0.3));
	}
	.middle :global(.avatar) {
		position: relative;
		width: 100%;
		height: auto;
		aspect-ratio: 1;
	}
	p {
		font: 1.125rem/1.3 var(--text);
		color: var(--muted);
		text-align: center;
		animation: fade-in 0.6s 1.4s backwards;
	}
	p b {
		font: 480 1.1875rem/1.2 var(--title);
		color: var(--ink);
	}
	@keyframes breathe {
		to {
			scale: 0.95;
		}
	}
	@keyframes about {
		from {
			rotate: -7deg;
		}
		to {
			rotate: 7deg;
		}
	}
	@keyframes pop {
		from {
			scale: 0;
		}
	}
</style>
