<script lang="ts">
	import { cubicInOut, cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import type { Year } from '$lib/api/schema';
	import type { Dye } from '$lib/dye';
	import Eye from '../Eye.svelte';
	import Marble from '../Marble.svelte';
	import Confetti from './Confetti.svelte';

	/** The year, as large as the screen will have it, cut out of the reader's own marbled sheet. The last digit was still the old one a moment ago. Under it is whose it was. */
	let { y, dye, inks }: { y: Year; dye: Dye | null | undefined; inks: string[] } = $props();
	const id = $props.id();
	const digits = $derived([...String(y.year)]);
	const before = $derived([...String(y.year! - 1)]);
	let open = $state(0);
	$effect(() => {
		const timer = setTimeout(() => (open = 1), 450);
		return () => clearTimeout(timer);
	});

	let [w, h] = $state([0, 0]);
	const across = $derived(w >= h ? 4 : 2);
	const size = $derived(across === 4 ? Math.min(w * 0.45, h * 0.7) : Math.min(w * 0.74, h * 0.38));
	/** What one takes up, and where it stands in that. */
	const cell = $derived({ w: size * 0.54, h: size * 0.94, foot: size * 0.82 });
	/** The round ones reach a little out of theirs. */
	const spare = $derived(size * 0.08);

	/** Seconds since it began. The sheet is cut along the figures themselves, so that nothing has to be laid over it: a slide that is turned over is flattened by the browser, and black would show. */
	const LASTS = 2.4;
	let now = $state(prefersReducedMotion.current ? LASTS : 0);
	$effect(() => {
		if (prefersReducedMotion.current) return;
		let began = 0;
		let frame = requestAnimationFrame(function step(time) {
			began ||= time;
			now = Math.min(LASTS, (time - began) / 1000);
			if (now < LASTS) frame = requestAnimationFrame(step);
		});
		return () => cancelAnimationFrame(frame);
	});
	const gone = (from: number, lasts: number) => Math.min(1, Math.max(0, (now - from) / lasts));
	/** Each comes up from below its cell, and the old one leaves over the top. */
	const cut = $derived(digits.flatMap((digit, i) => {
		const place = { x: spare + ((i % across) + 0.5) * cell.w, y: Math.floor(i / across) * cell.h, i };
		const come = (1 - cubicOut(gone(0.25 + i * 0.09, 1.1))) * cell.h;
		if (digit === before[i]) return [{ ...place, key: `${i}`, digit, off: come }];
		const turn = cubicInOut(gone(1.35, 0.95));
		return [...(turn < 1 ? [{ ...place, key: `${i} old`, digit: before[i], off: come - turn * cell.h }] : []), { ...place, key: `${i}`, digit, off: (1 - turn) * cell.h }];
	}));
</script>

<div class="opening" aria-hidden="true" bind:clientWidth={w} bind:clientHeight={h}>
	<span class="eye"><Eye {open} from={0} lively size={72} stroke={1.3} /></span>
	<div class="cut" style:width="{across * cell.w + spare * 2}px" style:height="{(4 / across) * cell.h}px" style:clip-path="url(#{id}-year)"><Marble seed={y.reader.avatarSeed || y.reader.userId} {dye} /></div>
	<svg width="0" height="0">
		{#each digits as _, i (i)}<clipPath id="{id}-{i}"><rect x={(i % across) * cell.w} y={Math.floor(i / across) * cell.h} width={cell.w + spare * 2} height={cell.h} /></clipPath>{/each}
		<clipPath id="{id}-year">
			{#each cut as { key, digit, x, y, off, i } (key)}<text {x} y={y + cell.foot + off} text-anchor="middle" font-size={size} clip-path="url(#{id}-{i})">{digit}</text>{/each}
		</clipPath>
	</svg>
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
	.cut :global(.sheet) {
		filter: brightness(1.25) saturate(1.1);
	}
	svg {
		position: absolute;
	}
	text {
		font-family: var(--title);
		font-weight: 560;
		font-variant-numeric: lining-nums tabular-nums;
	}
</style>
