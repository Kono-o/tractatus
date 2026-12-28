<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import type { Dye } from '$lib/dye';
	import Eye from '../Eye.svelte';
	import Marble from '../Marble.svelte';
	import Confetti from './Confetti.svelte';

	/** The year, as large as the screen will have it, cut out of the reader's own marbled sheet. The last digit was still the old one a moment ago. Under it is whose it was. */
	let { y, dye, inks }: { y: Year; dye: Dye | null | undefined; inks: string[] } = $props();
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
		<div class="paper"><Marble seed={y.reader.avatarSeed || y.reader.userId} {dye} /></div>
		<div class="digits">
			{#each digits as digit, i (i)}
				<span style:--i={i} class={{ turns: digit !== before[i] }}>{#if digit !== before[i]}<s>{before[i]}</s>{/if}<b>{digit}</b></span>
			{/each}
		</div>
	</div>
	<b class="who" style:--len={Math.max(7, y.reader.username.length + 1)}>@{y.reader.username}</b>
	<div class="party"><Confetti {inks} delay={1750} from={0.62} /></div>
</div>

<style>
	.party {
		position: absolute;
		inset: -9rem 0 -5rem;
		pointer-events: none;
	}
	.opening > .who {
		font: 440 min(4.25rem, 150cqw / var(--len), 12cqh) / 1.1 var(--title);
		letter-spacing: -0.04em;
		animation: rise-in 0.9s 1.1s var(--ease) backwards;
	}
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
		font: 560 min(74cqw, 38cqh) / 0.86 var(--title);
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
	.digits b,
	s {
		grid-area: 1 / 1;
		font-weight: inherit;
		text-decoration: none;
	}
	.digits b {
		animation: come 1.1s calc(0.25s + var(--i) * 0.09s) var(--ease) backwards;
	}
	.digits .turns b {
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
			font-size: min(47cqw, 70cqh);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		s {
			display: none;
		}
	}
</style>
