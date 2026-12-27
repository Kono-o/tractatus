<script lang="ts">
	import { onMount } from 'svelte';
	import { cubicInOut } from 'svelte/easing';
	import { prefersReducedMotion, Tween } from 'svelte/motion';
	import { STROKE } from '$lib/eye';
	import { MOODS } from '$lib/light';
	import { met } from '$lib/met';
	import { modal } from '$lib/modal';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { light } from '$lib/stores/light.svelte';
	import Eye from './Eye.svelte';
	import Light from './Light.svelte';
	import Scene from './Scene.svelte';

	/**
	 * The first time the app is opened: what it is for, and the way in. The pictures are not on the pages
	 * that are swiped but behind them, and turn as far as the finger has gone. One eye goes through all of
	 * it: it begins where the app woke up, sits in the name while there is something to look at, and ends
	 * up in the middle of the readers. `woken` is for when it is there already.
	 */
	let { woken = false, onend }: { woken?: boolean; onend: () => void } = $props();

	const PAGES = [
		{ title: 'A quiet place for books, and for what you make of them', body: 'A reading diary and a place to publish essays.', mood: MOODS.dawn },
		{ title: 'Every book you read', body: 'Log it, rate it and write a review. Your year fills up as you go.', mood: MOODS.diary },
		{ title: 'And what you made of it', body: 'Write essays. Drafts save themselves, and only you can see them until you publish.', mood: MOODS.essays },
		{ title: 'In good company', body: 'Follow a few readers to see what they write and finish, newest first.', mood: MOODS.people }
	];
	const SCENES = ['books', 'essay', 'readers'] as const;
	const LAST = PAGES.length - 1;
	/** How far it has been swiped, in pages. */
	let gone = $state(0);
	const at = $derived(Math.round(gone));
	let strip: HTMLElement;
	/** It turns by itself until somebody has turned it. */
	let touched = $state(false);
	let begun = $state(false);

	/* ── Turning ── */

	const TURN = 5600;
	let turning = 0;
	/** Slower than the browser would, since there is something to see on the way. */
	function show(i: number, duration = 850): void {
		cancelAnimationFrame(turning);
		const [from, to] = [strip.scrollLeft, i * strip.clientWidth];
		if (prefersReducedMotion.current) return strip.scrollTo({ left: to, behavior: 'instant' });
		strip.style.scrollSnapType = 'none';
		let start: number | undefined;
		const move = (now: number) => {
			const t = Math.min(1, (now - (start ??= now)) / duration);
			strip.scrollLeft = from + (to - from) * cubicInOut(t);
			if (t < 1) turning = requestAnimationFrame(move);
			else strip.style.scrollSnapType = '';
		};
		turning = requestAnimationFrame(move);
	}
	function take(): void {
		touched = true;
		cancelAnimationFrame(turning);
		strip.style.scrollSnapType = '';
	}
	$effect(() => {
		if (touched || !begun || at === LAST || prefersReducedMotion.current) return;
		const timer = setTimeout(() => show(at + 1, 1250), TURN);
		return () => clearTimeout(timer);
	});

	/* ── The eye ── */

	/** As large as it is when the app wakes. */
	const ASLEEP = 137.5;
	const DOCKED = 26;
	const AMONG = 84;
	/** `w` is how thick its line is, in the 24 by 24 it is drawn in: finer the larger it is. */
	interface Spot { x: number; y: number; s: number; w: number }
	let page: HTMLElement;
	let stage: HTMLElement;
	let dock: HTMLElement;
	let eye = $state<HTMLElement>();
	let size = $state(0);
	/** The pictures are made for a phone of the usual size. */
	let fit = $state(1);
	let spots = $state.raw<Spot[]>([]);
	let open = $state(0);

	const middle = (el: Element) => {
		const [box, all] = [el.getBoundingClientRect(), page.getBoundingClientRect()];
		return { x: box.x - all.x + box.width / 2, y: box.y - all.y + box.height / 2 };
	};
	function measure(): void {
		size = Math.round(Math.min(stage.clientWidth * 0.62, stage.clientHeight * 0.85, 260));
		fit = Math.min(1.6, stage.clientHeight / 300, Math.max(1, stage.clientWidth / 440));
		const [here, name] = [middle(stage), { ...middle(dock), s: DOCKED / size, w: STROKE }];
		spots = [{ ...here, s: 1, w: 1.15 }, name, name, { ...here, s: (AMONG * fit) / size, w: 1.6 }];
	}
	const put = ({ x, y, s }: Omit<Spot, 'w'>) => `translate3d(${(x - size / 2).toFixed(1)}px, ${(y - size / 2).toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
	const now = $derived.by((): Spot => {
		if (!spots.length) return { x: 0, y: 0, s: 1, w: STROKE };
		const i = Math.min(LAST - 1, Math.max(0, Math.floor(gone)));
		const f = cubicInOut(Math.min(1, Math.max(0, gone - i)));
		const mix = (key: keyof Spot) => spots[i][key] + (spots[i + 1][key] - spots[i][key]) * f;
		return { x: mix('x'), y: mix('y'), s: mix('s'), w: mix('w') };
	});
	/** Until it has left the middle of the screen, it is the one the app woke up with. */
	const sleepy = new Tween(1, { duration: 900, easing: cubicInOut });
	/** How far the eye is in its place beside the name, which takes that place without it. */
	const docked = $derived(Math.min(1, Math.max(0, gone), Math.max(0, LAST - gone)));

	onMount(() => {
		met();
		measure();
		const watch = new ResizeObserver(measure);
		watch.observe(stage);
		open = 1;
		const start = put({ x: page.clientWidth / 2, y: page.clientHeight / 2 - 1.3, s: ASLEEP / size });
		if (!prefersReducedMotion.current) eye?.animate([{ transform: start }, { transform: put(spots[0]) }], { duration: 1000, delay: woken ? 60 : 420, easing: 'cubic-bezier(0.6, 0, 0.16, 1)', fill: 'backwards' });
		void sleepy.set(0, { duration: prefersReducedMotion.current ? 0 : 1000 });
		begun = true;
		return () => (watch.disconnect(), cancelAnimationFrame(turning));
	});

	function enter(join?: boolean) {
		light.swell();
		onend();
		if (join !== undefined) dialogs.signIn = { reason: '', join };
	}
	const lift = (_: Element) => ({ duration: prefersReducedMotion.current ? 0 : 480, easing: cubicInOut, css: (t: number, u: number) => `opacity:${Math.min(1, t * 1.6)};transform:translateY(${u * -7}%) scale(${1 + u * 0.04})` });
</script>

<dialog
	class="whole"
	{@attach modal(() => enter())}
	aria-label="Tractatus"
	oncancel={(e) => {
		e.preventDefault();
		enter();
	}}
>
	<!-- Opened by nobody's hand, so no button should look chosen. -->
	<div class={['page', { woken }]} tabindex="-1" data-autofocus bind:this={page} out:lift|global>
		<Light lit={{ mood: PAGES[at].mood, strength: 1 }} />
		<header><i class="dock" bind:this={dock}></i><b style:transform="translateX({(docked - 1) * 2.125}rem)">Tractatus</b><button type="button" class="btn btn--quiet" onclick={() => enter()}>Look around</button></header>

		<div class="stage" bind:this={stage} aria-hidden="true" style:--fit={fit}>
			{#each SCENES as scene, i (scene)}
				{const off = $derived(Math.min(1, Math.max(-1, gone - i - 1)))}
				<div class="layer" style:--off={off} style:--far={Math.abs(off)} style:visibility={Math.abs(off) < 1 ? 'visible' : 'hidden'}><Scene of={scene} on={at === i + 1} hollow /></div>
			{/each}
		</div>
		<span class="eye" bind:this={eye} style:width="{size}px" style:height="{size}px" style:transform={put(now)}><Eye {open} from={woken ? 1 : 0} lively {size} stroke={now.w + (STROKE - now.w) * sleepy.current} /></span>

		<div class="strip" bind:this={strip} role="group" aria-label="What it is for" onpointerdown={take} onwheel={take}
			onscroll={(e) => (gone = e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth))}>
			{#each PAGES as { title, body }, i (title)}
				<section class={{ on: at === i, first: !i }} aria-label={title}>
					<h2>{title}</h2>
					<p>{body}</p>
				</section>
			{/each}
		</div>

		<div class="dots">{#each PAGES as { title }, i (title)}<button type="button" class={{ on: at === i, by: !touched && i < LAST }} aria-label={title} aria-current={at === i ? 'true' : undefined} onclick={() => (take(), show(i))}></button>{/each}</div>
		<footer>
			<button type="button" class="btn btn--primary btn--block" onclick={() => enter(true)}>Create an account</button>
			<button type="button" class="btn btn--block" onclick={() => enter(false)}>I have one</button>
		</footer>
	</div>
</dialog>

<style>
	dialog {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		background: none;
		color: var(--ink);
		overflow: clip;
	}
	.page {
		--words: clamp(10.5rem, 25dvh, 13rem);
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template: auto minmax(0, 1fr) var(--words) auto auto / minmax(0, 1fr);
		height: 100%;
		padding-top: var(--safe-top);
		background: var(--bg);
		outline: none;
		animation: fade-in 0.45s;
	}
	/* The screen was as empty as this one, with the eye where it still is. */
	.woken {
		animation: none;
	}
	header {
		grid-area: 1 / 1;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		height: var(--header-h);
		padding-inline: var(--pad) calc(var(--pad) - 0.75rem);
	}
	.dock {
		width: 26px;
		height: 26px;
	}
	header b {
		font: 420 1.25rem/1 var(--title);
		letter-spacing: -0.02em;
	}
	header .btn {
		margin-left: auto;
	}
	.eye {
		position: absolute;
		top: 0;
		left: 0;
		pointer-events: none;
	}
	.eye :global(svg) {
		display: block;
	}

	/* ── Behind the pages ── */
	.stage {
		grid-area: 2 / 1;
		position: relative;
		display: grid;
		perspective: 900px;
	}
	.layer {
		grid-area: 1 / 1;
		display: grid;
		opacity: calc(1.3 - var(--far) * 1.3);
		/* Slower than the words, as what is further away is, and turned towards the middle. */
		transform: translate3d(calc(var(--off) * -68vw), 0, calc(var(--far) * -180px)) rotateY(calc(var(--off) * 46deg)) rotate(calc(var(--off) * -7deg)) scale(var(--fit));
	}

	/* ── The pages ── */
	.strip {
		grid-area: 2 / 1 / 4 / 1;
		z-index: 1;
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 100%;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
	}
	section {
		display: grid;
		align-content: end;
		scroll-snap-align: start;
		scroll-snap-stop: always;
		padding: 0 var(--pad) 0.5rem;
		text-align: center;
	}
	h2 {
		font-size: clamp(2.125rem, 1.5rem + 3.2vw, 2.875rem);
		font-weight: 370;
		line-height: 1.04;
		letter-spacing: -0.032em;
		text-wrap: balance;
	}
	.first h2 {
		max-width: 13em;
		margin-inline: auto;
		font-size: clamp(2.125rem, 1.4rem + 3.8vw, 3.25rem);
	}
	p {
		max-width: 23rem;
		margin: 0.75rem auto 0;
		font: 400 1.125rem/1.4 var(--text);
		color: var(--muted);
		text-wrap: balance;
	}
	/* The words follow the picture they belong to. */
	section > :is(h2, p) {
		opacity: 0;
		translate: 0 18px;
		transition: opacity 0.25s, translate 0.25s var(--ease);
	}
	section.on > :is(h2, p) {
		opacity: 1;
		translate: 0 0;
		transition: opacity 0.6s 0.05s, translate 0.8s 0.05s var(--ease);
	}
	section.on > p {
		transition-delay: 0.14s;
	}
	.dots {
		grid-area: 4 / 1;
		z-index: 1;
		display: flex;
		justify-content: center;
		gap: 0.125rem;
		padding-block: 0.25rem 0.5rem;
	}
	.dots button {
		display: grid;
		place-items: center;
		height: 1.75rem;
		padding-inline: 0.25rem;
	}
	.dots button::before {
		content: '';
		width: 0.4375rem;
		height: 0.4375rem;
		border-radius: 99px;
		background: linear-gradient(var(--accent) 0 0) no-repeat var(--feed-rule);
		background-size: 0 100%;
		transition: width 0.5s var(--ease);
	}
	.dots .on::before {
		width: 1.75rem;
		background-size: 100% 100%;
	}
	footer {
		grid-area: 5 / 1;
		z-index: 1;
		display: grid;
		gap: 0.5rem;
		width: 100%;
		max-width: 26rem;
		margin-inline: auto;
		padding: 0.25rem var(--pad) calc(1rem + var(--safe-bottom));
	}
	footer .btn {
		min-height: 3.125rem;
		font-size: 1rem;
	}
	@media (prefers-reduced-motion: no-preference) {
		/* It fills until the next one is due. */
		.dots .on.by::before {
			animation: due 5.6s linear;
		}
		/* Once the eye has left the middle, there is room for the rest. */
		header b, header .btn, .strip, .dots, footer {
			animation: rise-in 0.7s 0.65s var(--ease) backwards;
		}
		.dots {
			animation-delay: 0.8s;
		}
		footer {
			animation-delay: 0.9s;
		}
	}
	@keyframes due {
		from { background-size: 0 100%; }
	}
</style>
