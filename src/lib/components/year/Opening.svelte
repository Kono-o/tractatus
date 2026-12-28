<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import Eye from '../Eye.svelte';
	import Marble from '../Marble.svelte';

	/** The year, as large as the screen will have it, cut out of the reader's own marbled sheet. The last digit was still the old one a moment ago. */
	let { y }: { y: Year } = $props();
	const digits = $derived([...String(y.year)]);
	const before = $derived([...String(y.year! - 1)]);
	let open = $state(0);
	$effect(() => {
		const timer = setTimeout(() => (open = 1), 450);
		return () => clearTimeout(timer);
	});
</script>

<div class="opening" aria-hidden="true">
	<span class="eye"><Eye {open} from={0} lively size={72} stroke={1.3} /></span>
	<div class="cut">
		<div class="paper"><Marble seed={y.reader.avatarSeed || y.reader.userId} dye={dyeOf(y.reader.avatarUrl)} /></div>
		<div class="digits">
			{#each digits as digit, i (i)}
				<span style:--i={i} class={{ turns: digit !== before[i] }}>{#if digit !== before[i]}<s>{before[i]}</s>{/if}<b>{digit}</b></span>
			{/each}
		</div>
	</div>
</div>

<style>
	.opening {
		position: absolute;
		inset: 0;
		display: grid;
		justify-items: center;
		align-content: center;
		gap: 1.5cqh;
	}
	.eye :global(svg) {
		display: block;
	}
	/* What is black in it lets the light behind through, and the figures are windows onto the sheet. */
	.cut {
		position: relative;
		isolation: isolate;
		width: 100cqw;
		mix-blend-mode: screen;
	}
	.paper {
		position: absolute;
		inset: 1px 0;
		filter: brightness(1.25) saturate(1.1);
	}
	.digits {
		position: relative;
		display: grid;
		grid-template-columns: repeat(2, auto);
		justify-content: center;
		background: #000;
		mix-blend-mode: multiply;
		font: 560 min(76cqw, 47cqh) / 0.86 var(--title);
		font-variant-numeric: lining-nums tabular-nums;
		letter-spacing: -0.05em;
		color: #fff;
	}
	.digits > span {
		display: grid;
		overflow: clip;
		padding: 0.13em 0.05em 0 0;
		margin-right: -0.05em;
	}
	b,
	s {
		grid-area: 1 / 1;
		font-weight: inherit;
		text-decoration: none;
	}
	b {
		animation: come 1.1s calc(0.25s + var(--i) * 0.09s) var(--ease) backwards;
	}
	.turns b {
		animation: come 0.95s 1.35s cubic-bezier(0.6, 0, 0.2, 1) backwards;
	}
	s {
		animation: come 1.1s calc(0.25s + var(--i) * 0.09s) var(--ease) backwards, go 0.95s 1.35s cubic-bezier(0.6, 0, 0.2, 1) forwards;
	}
	@keyframes come {
		from {
			transform: translateY(105%);
		}
	}
	@keyframes go {
		to {
			transform: translateY(-105%);
		}
	}
	@container (min-aspect-ratio: 1) {
		.digits {
			grid-template-columns: repeat(4, auto);
			font-size: min(47cqw, 84cqh);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		s {
			display: none;
		}
	}
</style>
