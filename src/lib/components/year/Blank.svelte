<script lang="ts">
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Feather from '@lucide/svelte/icons/feather';
	import Ruler from '@lucide/svelte/icons/ruler';
	import Star from '@lucide/svelte/icons/star';
	import { dress, girth } from '$lib/spine';
	import type { SceneId } from '$lib/year';

	/** What will be on a slide once there is something for it: the same books, without anything on them yet. */
	let { of }: { of: SceneId } = $props();
	const ROWS = [13, 11, 12];
	const back = (n: number) => ({ ...dress(`Blank ${n}`), thick: girth(90 + ((n * 137) % 520)) * 10 });
	const SIGNS = { author: Feather, best: Star, records: Ruler, read: BookOpen };
	const Sign = $derived(SIGNS[of as keyof typeof SIGNS] ?? Star);
</script>

<div class="blank {of}" aria-hidden="true">
	{#if of === 'books'}
		{#each ROWS as many, r (r)}
			<div class="shelf">{#each { length: many }, i (i)}{const { tall, thick } = $derived(back(r * 20 + i))}<i style:height="{tall * 100}%" style:flex-grow={thick} style:--i={r * 6 + i}></i>{/each}</div>
		{/each}
	{:else if of === 'pages'}
		<div class="pile">{#each { length: 9 }, i (i)}{const { tall, thick, luck } = $derived(back(i))}<i style:flex-grow={thick} style:width="{58 + (tall - 0.8) * 150}%" style:margin-left="{(luck - 0.5) * 9}%" style:--i={i * 2}></i>{/each}</div>
	{:else}
		{#each [-1, 1, 0] as side (side)}<div class="cover" style:--side={side} style:--i={side + 1}>{#if !side}<Sign size={64} strokeWidth={1.25} />{/if}</div>{/each}
	{/if}
</div>

<style>
	.blank {
		--dull: color-mix(in srgb, #fff 17%, #14131c);
		position: absolute;
		inset: 0;
		display: grid;
		align-content: center;
		justify-items: center;
		gap: min(2rem, 5cqh);
	}
	.shelf {
		display: flex;
		align-items: end;
		gap: 2px;
		width: min(100%, 34rem);
		height: min(24cqh, 9rem);
		padding-right: 18%;
		border-bottom: 5px solid var(--board);
	}
	.shelf:nth-child(2) {
		padding: 0 6% 0 0;
	}
	.shelf:nth-child(3) {
		padding-right: 34%;
	}
	i {
		flex: 1 1 0;
		border-radius: 2px;
		background: var(--dull);
		animation: rise-in 0.6s calc(0.25s + var(--i) * 45ms) var(--ease) backwards;
	}
	.pile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 3px;
		width: min(86cqw, 28rem);
		height: min(74cqh, 20rem);
		border-bottom: 5px solid var(--board);
	}
	.cover {
		--w: min(52cqw, 44cqh, 17rem);
		grid-area: 1 / 1;
		display: grid;
		place-items: center;
		width: var(--w);
		aspect-ratio: 2 / 3;
		border-radius: 0.25rem 0.5rem 0.5rem 0.25rem;
		background: linear-gradient(90deg, rgb(0 0 0 / 0.3), transparent 5%, rgb(0 0 0 / 0.18) 6%, transparent 9%), color-mix(in srgb, #fff 24%, #14131c);
		color: rgb(255 255 255 / 0.86);
		transform: translateX(calc(var(--side) * 34%)) rotate(calc(var(--side) * 8deg));
		animation: fan-out 0.9s calc(0.2s + var(--i) * 80ms) var(--ease) backwards;
	}
	.cover:not(:last-child) {
		background-color: var(--dull);
	}
	@keyframes fan-out {
		from {
			opacity: 0;
			transform: translateY(18cqh) rotate(0deg);
		}
	}
</style>
