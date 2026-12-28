<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import { count } from '$lib/format';
	import Avatar from '../Avatar.svelte';

	/** Whose essays they read most, and what those were about. */
	let { y }: { y: Year } = $props();
	const writer = $derived(y.reading.writer);
</script>

<div class="others">
	{#if writer}
		<div class="face"><Avatar of={writer} size={400} eager /></div>
		<p class="name"><b>@{writer.username}</b><span>{count(writer.essays, 'essay')}</span></p>
	{/if}
	{#if y.reading.tags.length}<ul aria-label="What they were about">{#each y.reading.tags.slice(0, 5) as tag, i (tag)}<li style:--i={i}>{tag}</li>{/each}</ul>{/if}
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
		--s: min(74cqw, 56cqh);
		width: var(--s);
		animation: appear 1s 0.25s var(--ease) backwards, hover 5s ease-in-out infinite alternate;
	}
	.face :global(.avatar) {
		width: 100%;
		height: auto;
		aspect-ratio: 1;
	}
	.name {
		display: grid;
		gap: 0.25rem;
		text-align: center;
		animation: fade-in 0.6s 0.7s backwards;
	}
	.name b {
		font: 440 1.75rem/1 var(--title);
		letter-spacing: -0.02em;
	}
	.name span {
		font: 1.0625rem/1.2 var(--text);
		color: var(--muted);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.375rem;
	}
	li {
		padding: 0.4375rem 0.875rem;
		border-radius: 99px;
		background: rgb(255 255 255 / 0.16);
		font: 520 0.9375rem/1.2 var(--ui);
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
