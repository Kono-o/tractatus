<script lang="ts" module>
	export type Step = 'you' | 'books' | 'goal' | 'people' | 'recovery';
</script>

<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import { onMount, tick } from 'svelte';
	import { backOut, cubicIn } from 'svelte/easing';
	import { prefersReducedMotion, Spring } from 'svelte/motion';
	import type { AuthorRef, Favorite } from '$lib/api/schema';
	import { cloth } from '$lib/cloth';
	import type { Mood } from '$lib/light';
	import { squash, swap } from '$lib/motion';
	import { readyToStir } from '$lib/sheets';
	import Avatar from './Avatar.svelte';
	import Banner from './Banner.svelte';
	import Cover from './Cover.svelte';
	import Eye from './Eye.svelte';

	/**
	 * Whoever has just joined, and what gathers round them as they set themselves up. It is one picture
	 * from beginning to end: their face stays in it, and the books, the pile, the readers and the lock come
	 * and go around it. An eye opens on it at the start, and shuts on it at the end.
	 */
	let {
		at, me, past, line, books, goal, readers, safe, mood, onready, onshuffle, onback, onadd, onremove
	}: {
		at: Step;
		me: { avatarSeed: string; avatarUrl: string | null };
		/** Papers they had a moment ago and may want again. */
		past: string[];
		line: string;
		books: Favorite[];
		goal: number;
		readers: { person: AuthorRef; followed: boolean }[];
		/** There is a way back in now. */
		safe: boolean;
		mood: Mood;
		/** The picture is there, and the words may come. */
		onready: () => void;
		onshuffle: () => void;
		onback: (seed: string) => void;
		onadd: () => void;
		onremove: (book: Favorite) => void;
	} = $props();

	const ORDER: Step[] = ['you', 'books', 'goal', 'people', 'recovery'];
	const SLOTS = 4;
	/** A pile of more than this would not look any higher. */
	const MOST = 64;
	const calm = () => prefersReducedMotion.current;
	const step = $derived(ORDER.indexOf(at));

	/* ── Where everything is, from the middle of the picture ── */

	let wide = $state(0);
	let high = $state(0);
	const r = $derived(Math.min(wide, high) / 2);
	/** The face is drawn as large as it will ever be here, and made smaller from there. */
	const size = $derived(Math.round(Math.min(r * 1.2, 344)));
	/** From the middle of the picture to the middle of the screen, where it all begins. */
	let middle = $state({ x: 0, y: 0 });

	const many = $derived(Math.min(MOST, Math.max(0, Math.round(goal) || 0)));
	const thick = $derived(Math.min(r * 0.088, 21, (r * 1.1) / Math.max(1, many)));
	const ground = $derived(r * 0.88);

	/** What is going on: the eye is shut, it opens, its paper runs over everything, and all is as it should be. */
	let act = $state<'shut' | 'awake' | 'flood' | 'settled' | 'leaving'>('shut');
	/** Lies over the words as well. */
	let over = $state(true);
	const begun = $derived(act === 'settled' || act === 'leaving');

	const face = $derived.by(() => {
		if (!begun) return { ...middle, s: 1 };
		if (at === 'you') return { x: 0, y: line && wide > 480 ? -r * 0.1 : 0, s: 1 };
		if (at === 'books') return { x: 0, y: -r * 0.32, s: 0.94 };
		if (at === 'goal') return { x: 0, y: ground - many * thick - size * 0.21, s: 0.42 };
		if (at === 'people') return { x: 0, y: 0, s: 0.5 };
		return { x: 0, y: 0, s: 0.8 };
	});

	const cover = $derived(Math.min(wide * 0.19, r * 0.52, 138));
	function slot(i: number): string {
		const n = i - (SLOTS - 1) / 2;
		if (step < 1) return `translate3d(${n * cover * 0.5}px, ${r * 1.5}px, 0) rotate(${n * 16}deg) scale(0.6)`;
		// Laid flat, which is how the pile begins.
		if (step > 1) return `translate3d(0, ${ground - cover * 0.3}px, 0) rotate(90deg) scale(0.4)`;
		return `translate3d(${n * cover * 1.17}px, ${r * 0.4 + n * n * cover * 0.055}px, 46px) rotate(${n * 4.5}deg)`;
	}
	const spines = $derived(
		Array.from({ length: many }, (_, i) => {
			const luck = (n: number) => ((Math.imul(i + 3, n) >>> 0) % 997) / 997;
			return { ...cloth(`${i}`), long: 74 + luck(2654435761) * 26, askew: (luck(1597334677) - 0.5) * 9, bands: luck(3812015801) > 0.45 };
		})
	);
	/** How many of them lay there before the last change. */
	let lying = 0;
	$effect(() => {
		const now = at === 'goal' ? many : 0;
		const timer = setTimeout(() => (lying = now), 50);
		return () => clearTimeout(timer);
	});
	const around = (i: number, n: number, reach: number) => {
		const angle = (i / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
		return `translate3d(${(Math.cos(angle) * reach).toFixed(1)}px, ${(Math.sin(angle) * reach).toFixed(1)}px, 0)`;
	};
	/** Papers from before go round the new one like moons, the latest lowest. */
	const moon = (i: number) => {
		const angle = ((38 - i * 25) * Math.PI) / 180;
		const reach = size / 2 + Math.min(34, r * 0.22);
		return `translate3d(${(Math.cos(angle) * reach).toFixed(1)}px, ${(Math.sin(angle) * reach).toFixed(1)}px, 24px)`;
	};

	/* ── What it does ── */

	let disc = $state<HTMLElement>();
	let wave = $state<HTMLElement>();
	let whole = $state<HTMLElement>();
	let eye = $state<Eye>();
	const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

	/** Large enough to cover the screen from where it is. */
	function flooding(): string {
		const box = disc!.getBoundingClientRect();
		const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
		const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
		return `scale(${((far * 2.1) / Math.max(1, size * face.s)).toFixed(2)})`;
	}

	async function wake() {
		if (calm()) return settle();
		await tick();
		const box = whole!.getBoundingClientRect();
		middle = { x: innerWidth / 2 - box.x - box.width / 2, y: innerHeight / 2 - box.y - box.height / 2 };
		await pause(320);
		act = 'awake';
		await pause(720);
		if (!disc) return;
		act = 'flood';
		const covering = flooding();
		await disc.animate([{ transform: 'scale(0)' }, { transform: covering }], { duration: 640, easing: 'cubic-bezier(0.55, 0, 0.35, 1)', fill: 'forwards' }).finished;
		if (!disc) return;
		settle();
		disc.getAnimations().forEach((one) => one.cancel());
		const back = disc.animate([{ transform: covering }, { transform: 'none' }], { duration: 1050, easing: 'cubic-bezier(0.3, 0.9, 0.25, 1)' });
		over = true;
		await back.finished;
		over = false;
	}
	function settle() {
		act = 'settled';
		over = false;
		onready();
	}

	/** The same the other way round, at the end. */
	export async function leave(): Promise<void> {
		if (calm() || !disc || !high) return;
		act = 'leaving';
		over = true;
		eye?.react('glad');
		await pause(420);
		await disc?.animate([{ transform: 'none' }, { transform: flooding() }], { duration: 620, easing: 'cubic-bezier(0.6, 0, 0.3, 1)', fill: 'forwards' }).finished.catch(() => {});
	}

	/** Something came to it. */
	export function stir(): void {
		if (calm() || !begun) return;
		squash(disc);
		wave?.animate([{ opacity: 0.55, transform: 'none' }, { opacity: 0, transform: 'scale(1.75)' }], { duration: 950, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' });
	}
	/** Where the last book chosen lies, for one that is on its way there. */
	export const landing = (): HTMLElement | undefined => [...(whole?.querySelectorAll<HTMLElement>('.slot span.cover') ?? [])].at(-1);

	onMount(() => void wake().catch(() => settle()));
	onMount(readyToStir);

	/* It leans towards the pointer, a little. */
	const lean = new Spring({ x: 0, y: 0 }, { stiffness: 0.06, damping: 0.55 });
	onMount(() => {
		if (!matchMedia('(hover: hover)').matches) return;
		const follow = ({ clientX, clientY, pointerType }: PointerEvent) => {
			if (pointerType === 'mouse' && !calm()) lean.target = { x: (clientX / innerWidth - 0.5) * 2, y: (clientY / innerHeight - 0.5) * 2 };
		};
		addEventListener('pointermove', follow, { passive: true });
		return () => removeEventListener('pointermove', follow);
	});

	const ms = (n: number) => (calm() ? 0 : n);
	const land = (_: Element) => ({ duration: ms(520), easing: backOut, css: (t: number, u: number) => `opacity:${Math.min(1, t * 2)};transform:translateY(${u * -34}px) scale(${1 + u * 0.12})` });
	/** One lands at once. Several come down after each other. */
	const drop = (_: Element, i: number) => ({ delay: ms(Math.max(0, i - lying) * 24), duration: ms(420), easing: backOut, css: (t: number, u: number) => `opacity:${Math.min(1, t * 2)};transform:translateY(${-u * 30}px) rotate(${u * 5}deg)` });
	const draw = (_: Element) => ({ duration: ms(200), easing: cubicIn, css: (t: number, u: number) => `opacity:${t};transform:translateX(${u * 46}px) rotate(${u * 3}deg)` });
	const gone = (_: Element) => ({ duration: ms(260), easing: cubicIn, css: (t: number, u: number) => `opacity:${t};scale:${1 - u * 0.4}` });
</script>

<div class={['gathering', { over }]} bind:this={whole} bind:clientWidth={wide} bind:clientHeight={high} style:--glow={mood[2]} style:--glow-2={mood[3]}>
	{#if r}
		<div class="tilt" style:transform={over ? 'none' : `rotateY(${lean.current.x * 7}deg) rotateX(${lean.current.y * -6}deg)`} style:--size="{size}px">
			{#if at === 'people'}
				<div class="orbits" out:gone>
					<i style:--reach="{r * 0.56}px"></i><i style:--reach="{r * 0.8}px"></i>
					<div class="ring">
						{#each readers as { person, followed }, i (person.userId)}
							<span class={{ followed }} style:--i={i} style:transform="{around(i, readers.length, followed ? r * 0.56 : r * 0.8)} scale({followed ? 1 : 0.76})">
								<b><Avatar of={person} size={Math.round(Math.min(64, r * 0.36))} eager /></b>
							</span>
						{/each}
					</div>
				</div>
			{/if}

			{#if at === 'goal'}
				<div class="pile" aria-hidden="true" out:gone style:--thick="{thick.toFixed(2)}px" style:width="{r * 1.02}px" style:height="{r * 1.2}px" style:transform="translate3d(0, {ground - r * 0.6}px, 0)">
					{#each spines as { paper, ink, long, askew, bands }, i (i)}
						<i class={{ bands }} style:width="{long}%" style:translate="{askew}% 0" style:background-color={paper} style:--ink={ink} in:drop|global={i} out:draw></i>
					{/each}
				</div>
			{/if}

			<div class={['face', { moves: begun }]} style:transform="translate3d({face.x}px, {face.y}px, 0) scale({face.s})">
				<div class={['float', { rests: at === 'goal' || !begun }]}>
					<i class={['halo', { lit: begun }]}></i>
					<i class="wave" bind:this={wave}></i>
					<!-- It can be pressed as well, but the button that says so is beside it. -->
					<button type="button" class={['disc', { bare: !begun && act !== 'flood' }]} tabindex="-1" aria-hidden="true" disabled={at !== 'you' || Boolean(me.avatarUrl) || !begun} bind:this={disc} onclick={onshuffle}>
						{#if me.avatarUrl}<Avatar of={me} {size} eager />{:else}<Banner of={me} from="50% 50%" />{/if}
						<span class={['shade', { on: !begun || at === 'recovery' }]}></span>
					</button>
					<span class={['eye', { on: !begun || at === 'recovery', white: act === 'flood' || begun }]} aria-hidden="true">
						<Eye bind:this={eye} open={(begun ? safe || act === 'leaving' : act !== 'shut') ? 1 : 0} from={0} lively size={size * 0.64} stroke={1.2} />
					</span>
				</div>
			</div>

			{#if at === 'you' && begun && !me.avatarUrl}
				{#each past as seed, i (seed)}
					<button type="button" class="moon" aria-label="Go back to earlier pattern {i + 1}" title="Go back to this one" style:transform={moon(i)} onclick={() => onback(seed)} out:gone><Avatar of={{ avatarSeed: seed, avatarUrl: null }} size={40} eager /></button>
				{/each}
			{/if}
			{#if at === 'you' && begun && line.trim() && wide > 480}
				<p class="line" aria-hidden="true" transition:swap style:top="calc(50% + {size / 2 + r * 0.06}px)">{line}</p>
			{/if}

			{#each { length: SLOTS }, i (i)}
				{const book = $derived(books[i])}
				<div class={['slot', { there: step === 1 && begun }]} inert={step !== 1} style:--i={step === 1 ? i : 0} style:width="{cover}px" style:transform={slot(i)}>
					{#if book}
						{#key book.bookId}
							<div in:land>
								<Cover src={book.coverUrl} title={book.title} author={book.bookAuthor} eager />
								<button type="button" class="remove" aria-label="Remove {book.title}" onclick={() => onremove(book)}><X size={13} /></button>
							</div>
						{/key}
					{:else}
						<button type="button" class={['empty', { next: i === books.length }]} tabindex="-1" aria-hidden="true" onclick={onadd}>{#if i === books.length}<Plus size={20} />{/if}</button>
					{/if}
				</div>
			{/each}

			{#if at === 'recovery'}
				<svg class={['dial', { safe }]} viewBox="-50 -50 100 100" aria-hidden="true" out:gone style:width="{size * 0.8 * 1.42}px">
					<!-- One for each letter of the code, in its eight groups of four. -->
					{#each { length: 32 }, i (i)}<line y1={i % 4 ? -45.5 : -47.5} y2="-41.5" transform="rotate({i * 11.25})" style:--i={i} />{/each}
				</svg>
			{/if}
		</div>
	{/if}
</div>

<style>
	/* Told what they are, so that they can go from one colour to the next. */
	@property --glow {
		syntax: '<color>';
		inherits: true;
		initial-value: transparent;
	}
	@property --glow-2 {
		syntax: '<color>';
		inherits: true;
		initial-value: transparent;
	}
	.gathering {
		transition: --glow 1.1s, --glow-2 1.1s;
		--cast: rgb(0 0 0 / 0.2);
		position: relative;
		display: grid;
		min-width: 0;
		min-height: 0;
		perspective: 1100px;
	}
	:global(.dark) .gathering {
		--cast: rgb(0 0 0 / 0.5);
	}
	.over {
		z-index: 5;
		pointer-events: none;
	}
	.tilt {
		display: grid;
		transform-style: preserve-3d;
	}
	.tilt > :global(*) {
		grid-area: 1 / 1;
		place-self: center;
	}

	/* ── The face ── */
	.face {
		position: relative;
		width: var(--size);
		height: var(--size);
	}
	.moves {
		transition: transform 1s var(--spring);
	}
	.float {
		--sway: 6px;
		position: absolute;
		inset: 0;
	}
	.rests {
		--sway: 0px;
	}
	.disc {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		border-radius: 50%;
		overflow: hidden;
		box-shadow: 0 1.75rem 3.5rem -1rem var(--cast);
		will-change: transform;
	}
	.disc:enabled {
		cursor: pointer;
	}
	.disc:disabled {
		opacity: 1;
	}
	/* There is only the eye at first. */
	.bare {
		visibility: hidden;
	}
	.shade {
		position: absolute;
		inset: 0;
		background: radial-gradient(closest-side, rgb(0 0 0 / 0.42), rgb(0 0 0 / 0.1));
		opacity: 0;
		transition: opacity 0.6s;
	}
	.shade.on {
		opacity: 1;
	}
	.halo {
		position: absolute;
		inset: -42%;
		border-radius: 50%;
		background: radial-gradient(closest-side, color-mix(in srgb, var(--glow) 58%, transparent) 45%, color-mix(in srgb, var(--glow-2) 16%, transparent) 74%, transparent);
		opacity: 0;
		transition: opacity 1.2s 0.5s;
	}
	.halo.lit {
		opacity: 0.55;
	}
	.wave {
		position: absolute;
		inset: 0;
		border: 1.5px solid var(--glow-2);
		border-radius: 50%;
		opacity: 0;
	}
	.eye {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		color: var(--ink);
		opacity: 0;
		scale: 0.72;
		pointer-events: none;
		transition: opacity 0.35s, scale 0.6s var(--ease), color 0.25s;
	}
	.eye.on {
		opacity: 1;
		scale: 1;
		transition: opacity 0.4s 0.1s, scale 0.8s var(--spring), color 0.25s;
	}
	.white {
		color: #fff;
	}

	/* ── Papers from before ── */
	.moon {
		border-radius: 50%;
		box-shadow: 0 0.5rem 1rem -0.375rem var(--cast);
		transition: transform 0.8s var(--spring), scale 0.3s var(--spring);
	}
	.moon:hover {
		scale: 1.14;
	}
	.moon:active {
		scale: 0.92;
	}
	.line {
		position: absolute;
		display: -webkit-box;
		max-width: 26rem;
		width: 80%;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		font: 400 1.25rem/1.4 var(--text);
		text-align: center;
		text-wrap: balance;
		overflow-wrap: anywhere;
		color: var(--ink);
	}

	/* ── Four books ── */
	.slot {
		aspect-ratio: 2 / 3;
		opacity: 0;
		transition: transform 0.7s var(--ease), opacity 0.3s;
	}
	.slot.there {
		opacity: 1;
		transition: transform 1s calc(var(--i) * 70ms) var(--spring), opacity 0.3s calc(var(--i) * 70ms);
	}
	.slot > div {
		position: relative;
		filter: drop-shadow(0 0.875rem 1.125rem var(--cast));
	}
	.empty {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		border-radius: 4px;
		background: color-mix(in srgb, var(--raised) 72%, transparent);
		color: var(--ink);
		transition: background-color 0.25s, translate 0.35s var(--ease);
	}
	.empty.next {
		background: var(--raised);
	}
	.empty:hover {
		background: var(--btn-over);
		translate: 0 -4px;
	}
	.remove {
		position: absolute;
		top: -0.625rem;
		right: -0.625rem;
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		background: var(--btn);
		color: var(--ink);
	}
	/* A finger needs more than what is seen. */
	.remove::after {
		content: '';
		position: absolute;
		inset: -0.5rem;
	}

	/* ── The pile ── */
	.pile {
		display: flex;
		flex-direction: column-reverse;
		align-items: center;
	}
	.pile::before {
		content: '';
		position: absolute;
		inset: auto -12% -0.75rem;
		height: 1.5rem;
		border-radius: 50%;
		background: radial-gradient(closest-side, var(--cast), transparent);
	}
	.pile i {
		flex: none;
		position: relative;
		height: calc(var(--thick) - 1px);
		margin-top: 1px;
		border-radius: 2.5px;
		background-image: linear-gradient(rgb(255 255 255 / 0.3), transparent 32%, transparent 62%, rgb(0 0 0 / 0.26));
	}
	/* Gilding at both ends of the spine, on every other one or so. */
	.bands::before {
		content: '';
		position: absolute;
		inset: 0 9%;
		border-inline: 2px solid var(--ink);
		opacity: 0.5;
	}

	/* ── Readers ── */
	.orbits,
	.ring {
		display: grid;
		place-items: center;
	}
	.orbits > *,
	.ring > * {
		grid-area: 1 / 1;
	}
	.orbits > i {
		width: calc(var(--reach) * 2);
		height: calc(var(--reach) * 2);
		border: 1px solid color-mix(in srgb, var(--ink) 13%, transparent);
		border-radius: 50%;
	}
	.ring span {
		transition: transform 1s var(--spring);
	}
	.ring b {
		display: block;
		border-radius: 50%;
		box-shadow: 0 0 1.25rem var(--cast);
		transition: box-shadow 0.6s;
	}
	.followed b {
		box-shadow: 0 0 0 2.5px var(--bg), 0 0 0 4.5px var(--glow-2), 0 0 2rem color-mix(in srgb, var(--glow-2) 45%, transparent);
	}

	/* ── The lock ── */
	.dial {
		overflow: visible;
		transition: transform 1.7s var(--spring);
	}
	.dial.safe {
		transform: rotate(135deg);
	}
	.dial line {
		stroke: var(--ink);
		stroke-width: 1.1;
		stroke-linecap: round;
		opacity: 0.28;
		transition: opacity 0.4s calc(var(--i) * 28ms);
	}
	.dial.safe line {
		opacity: 1;
	}

	@media (prefers-reduced-motion: no-preference) {
		.float {
			animation: float 5s ease-in-out infinite alternate;
		}
		.moon {
			animation: thrown 0.8s var(--spring) backwards;
		}
		.orbits > i {
			animation: widen 1s var(--ease) backwards;
		}
		.ring,
		.ring b {
			animation: spin 90s linear infinite;
		}
		.ring b {
			animation-direction: reverse;
		}
		.ring span {
			animation: thrown 1s calc(0.1s + var(--i) * 70ms) var(--spring) backwards;
		}
		.dial {
			animation: widen 0.9s 0.15s var(--ease) backwards;
		}
	}
	@keyframes float {
		from { translate: 0 calc(var(--sway) * -1); }
		to { translate: 0 var(--sway); }
	}
	/* Out of the middle, where the face is. */
	@keyframes thrown {
		from {
			opacity: 0;
			transform: scale(0.2);
		}
	}
	@keyframes widen {
		from {
			opacity: 0;
			scale: 0.55;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.face, .slot, .moon, .ring span, .dial, .dial line {
			transition: none !important;
		}
	}
</style>
