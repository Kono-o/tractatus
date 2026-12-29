<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resizeCover } from '$lib/api/books';
	import type { Drawn } from '$lib/spread';
	import { woven } from '$lib/texture';
	import cloth from '$lib/textures/cloth.png';
	import paper from '$lib/textures/paper.png';
	import Cover from '../Cover.svelte';

	/** A drawing out of spread.ts or slides.ts, as wide as the place it is in, or with `high` as tall as that. `face` is whoever is to be on it. */
	let { thing, high, face }: { thing: Drawn; high?: string; face?: Snippet } = $props();
	const share = (n: number, of: number) => `${(n / of) * 100}%`;
</script>

<div class="drawn" role="img" aria-label={thing.words.map(({ text }) => text).join(', ')} style:aspect-ratio="{thing.w} / {thing.h}" style:width={high && `calc(${high} * ${thing.w / thing.h})`} style:rotate={thing.tilt ? `${thing.tilt}deg` : undefined}>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- one of our own drawings -->
	<svg viewBox="0 0 {thing.w} {thing.h}">{@html woven(thing.art, { cloth, paper })}</svg>
	{#each thing.plates as { x, y, w, h, round = 0, arch, book }, i (i)}
		<span style:left={share(x, thing.w)} style:top={share(y, thing.h)} style:width={share(w, thing.w)} style:height={share(h, thing.h)} style:border-radius={arch ? `${share(round, w)} ${share(round, w)} 0 0 / ${share(round, h)} ${share(round, h)} 0 0` : `${share(round, w)} / ${share(round, h)}`}>
			{#if book}<Cover src={resizeCover(book.coverUrl, 'S')} title={book.title} author={book.bookAuthor} eager bare />{:else}{@render face?.()}{/if}
		</span>
	{/each}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- one of our own drawings -->
	{#if thing.over}<svg viewBox="0 0 {thing.w} {thing.h}">{@html woven(thing.over, { cloth, paper })}</svg>{/if}
	<svg viewBox="0 0 {thing.w} {thing.h}">{#each thing.words as { x, y, size, text, ink, face, from }, i (i)}<text {x} {y} font-size={size} fill={ink} text-anchor={from} class={face}>{text}</text>{/each}</svg>
</div>

<style>
	.drawn {
		position: relative;
		width: 100%;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	span {
		position: absolute;
		overflow: hidden;
	}
	span > :global(*) {
		width: 100%;
		height: 100%;
	}
	text {
		font-family: var(--ui);
		font-weight: 500;
	}
	.title {
		font-family: var(--title);
		font-weight: 420;
		font-variant-numeric: lining-nums;
		letter-spacing: -0.025em;
	}
	/* It is marked from the first week to the last. */
	svg :global(.line) {
		transform-box: fill-box;
		transform-origin: left;
		animation: mark 0.4s calc(1.9s + var(--w) * 24ms) var(--ease) backwards;
	}
	svg :global(.day) {
		transform-box: fill-box;
		transform-origin: center;
		animation: ink 0.4s calc(0.5s + var(--w) * 40ms) var(--spring) backwards;
	}
	@keyframes ink {
		from {
			opacity: 0;
			transform: scale(0);
		}
	}
	@keyframes mark {
		from {
			transform: scaleX(0);
		}
	}
</style>
