<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import { count } from '$lib/format';
	import { label, stamp } from '$lib/slides';
	import Avatar from '../Avatar.svelte';
	import Drawn from './Drawn.svelte';

	/** Whose essays they read most, and what those were about. */
	let { y, inks }: { y: Year; inks: readonly string[] } = $props();
	const writer = $derived(y.reading.writer);
</script>

<div class="others">
	{#if writer}
		<div class="face"><Drawn thing={stamp(`@${writer.username}`, count(writer.essays, 'essay'), inks[0], true)}>{#snippet face()}<Avatar of={writer} size={400} eager />{/snippet}</Drawn></div>
	{/if}
	{#if y.reading.tags.length}<ul aria-label="What they were about">{#each y.reading.tags.slice(0, 5) as tag, i (tag)}<li style:--i={i}><Drawn thing={label(tag, inks[i % 3])} high="2.125rem" /></li>{/each}</ul>{/if}
</div>

<style>
	.others {
		position: absolute;
		inset: 0;
		display: grid;
		align-content: center;
		justify-items: center;
		gap: 1.25rem;
	}
	.face {
		--s: min(62cqw, 56cqh);
		width: var(--s);
		animation: appear 1s 0.25s var(--ease) backwards, hover 5s ease-in-out infinite alternate;
	}
	.face :global(.avatar) {
		width: 100%;
		height: auto;
		aspect-ratio: 1;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.625rem;
	}
	li {
		animation: rise-in 0.5s calc(0.9s + var(--i) * 80ms) var(--ease) backwards, hover 3.6s calc(var(--i) * -0.8s) ease-in-out infinite alternate;
	}
	@keyframes hover {
		from {
			translate: 0 -0.1875rem;
		}
		to {
			translate: 0 0.1875rem;
		}
	}
	@keyframes appear {
		from {
			opacity: 0;
			transform: scale(0.72);
		}
	}
</style>
