<script lang="ts">
	import { backOut, cubicIn } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { cloth } from '$lib/cloth';

	/** So many books, standing on a shelf. One more drops into place at the end; one fewer is taken out. */
	let { many }: { many: number } = $props();
	/** More than this and they would be lines, not books. */
	const MOST = 72;
	const books = $derived(
		Array.from({ length: Math.min(MOST, Math.max(0, many)) }, (_, i) => {
			const luck = (n: number) => ((Math.imul(i + 3, n) >>> 0) % 997) / 997;
			return { ...cloth(`${i}`), tall: 66 + luck(2654435761) * 34, thick: 0.75 + luck(1597334677) * 0.7, bands: luck(3812015801) > 0.5 };
		})
	);
	const ms = (n: number) => (prefersReducedMotion.current ? 0 : n);
	const drop = (_: Element) => ({ duration: ms(420), easing: backOut, css: (t: number, u: number) => `opacity:${Math.min(1, t * 2)};transform:translateY(${-u * 38}px) rotate(${u * 7}deg)` });
	const lift = (_: Element) => ({ duration: ms(180), easing: cubicIn, css: (t: number, u: number) => `opacity:${t};transform:translateY(${-u * 26}px)` });
</script>

<div class="spines" aria-hidden="true" style:--gap="{books.length > 40 ? 1 : 2}px">
	{#each books as { paper, ink, tall, thick, bands }, i (i)}
		<i class={{ bands }} style:--i={i} style:height="{tall}%" style:flex-grow={thick} style:background-color={paper} style:--ink={ink} in:drop out:lift></i>
	{/each}
</div>

<style>
	.spines {
		display: flex;
		align-items: end;
		justify-content: center;
		gap: var(--gap);
		height: 5.5rem;
		padding-inline: 0.5rem;
		/* The board they stand on. */
		border-bottom: 3px solid var(--raised);
		border-radius: 0 0 3px 3px;
	}
	i {
		flex: 0 1 0.25rem;
		position: relative;
		max-width: 1.125rem;
		min-width: 1.5px;
		border-radius: 2px 2px 0 0;
		background-image: linear-gradient(90deg, rgb(255 255 255 / 0.28), transparent 30%, transparent 70%, rgb(0 0 0 / 0.22));
		transform-origin: 50% 100%;
		animation: stand 0.5s calc(0.15s + var(--i) * 22ms) var(--ease) backwards;
	}
	/* Two lines of gilding, on every other one or so. */
	.bands::before {
		content: '';
		position: absolute;
		inset: 14% 18% auto;
		height: 12%;
		border-block: 1.5px solid var(--ink);
		opacity: 0.55;
	}
	@keyframes stand {
		from { opacity: 0; translate: 0 -1.25rem; }
	}
</style>
