<script lang="ts" module>
	/** What it does while it is left alone, over and over. */
	export type Mood = 'still' | 'reading' | 'searching' | 'dozing';
	/** What it does once. */
	export type Reaction = 'blink' | 'glad' | 'alarmed';
</script>

<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { cubicIn, cubicOut } from 'svelte/easing';
	import { prefersReducedMotion, Spring, Tween } from 'svelte/motion';
	import { between, IRIS, LASHES, LID, SHUT, STROKE, UNDER } from '$lib/eye';

	/**
	 * The eye from the logo, alive. How far it is open, where it looks and how it blinks are separate
	 * things here, so any of them can happen during any other. The lids change shape instead of being
	 * squashed, and the line keeps its thickness all the way.
	 */
	let {
		open,
		from = open,
		mood = 'still',
		lively = false,
		look,
		greet,
		size = 24,
		stroke = STROKE
	}: {
		/** 0 is shut, 1 is open, and anything between is somewhere between. */
		open: number;
		/** Where it starts, for one that should be seen opening. */
		from?: number;
		mood?: Mood;
		/** Blinks now and then, and watches the pointer. */
		lively?: boolean;
		/** Where something is going on that it keeps an eye on, from the middle of its own 24 by 24. */
		look?: { x: number; y: number };
		/** Done once as it appears. */
		greet?: Reaction;
		size?: number;
		stroke?: number;
	} = $props();

	const id = $props.id();
	const start = untrack(() => from);
	const lids = new Spring(start, { stiffness: 0.11, damping: 0.62, precision: 0.002 });
	const lashes = new Spring(start < 0.1 ? 1 : 0, { stiffness: 0.16, damping: 0.4, precision: 0.005 });
	const gaze = new Spring({ x: 0, y: 0 }, { stiffness: 0.2, damping: 0.75, precision: 0.01 });
	const pupil = new Spring(1, { stiffness: 0.2, damping: 0.5, precision: 0.005 });
	const lift = new Spring(0, { stiffness: 0.12, damping: 0.42, precision: 0.01 });
	const blink = new Tween(0);
	const smile = new Tween(0, { duration: 260, easing: cubicOut });

	const wide = $derived(Math.max(0, lids.current));
	const lower = $derived.by(() => {
		const lid = between(SHUT, UNDER, wide);
		return smile.current ? between(lid, between(SHUT, LID, wide), smile.current * 0.62) : lid;
	});
	const upper = $derived.by(() => {
		const lid = between(SHUT, LID, wide);
		return blink.current ? between(lid, lower, blink.current) : lid;
	});
	const clamp = (n: number) => Math.min(1, Math.max(0, n));

	const calm = () => prefersReducedMotion.current;
	const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
	/** Goes up each time something new begins, so what was going on before knows to stop. */
	let turn = 0;

	async function shutFor(ms = 40) {
		await blink.set(1, { duration: 95, easing: cubicIn });
		await pause(ms);
		await blink.set(0, { duration: 190, easing: cubicOut });
	}

	function rest() {
		lids.target = open;
		lashes.target = open < 0.1 ? 1 : 0;
		pupil.target = 1;
		lift.target = 0;
		gaze.target = look ?? { x: 0, y: 0 };
		void smile.set(0);
	}

	/** Up from what it follows for a moment, at whoever else is watching it. */
	let glancing = false;
	async function watch(on: () => boolean) {
		await pause(2400 + Math.random() * 2600);
		if (!on() || document.hidden) return;
		if (Math.random() < 0.4) {
			glancing = true;
			gaze.target = { x: 0, y: -0.3 };
			await pause(620);
			glancing = false;
			if (!on()) return;
			if (look) gaze.target = look;
		}
		await shutFor();
	}

	/** One round of a mood. `on` turns false when something else has begun. */
	const ROUNDS: Record<Mood, (on: () => boolean) => Promise<void>> = {
		async still(on) {
			if (look) return watch(on);
			await pause(open > 0.5 ? 4500 + Math.random() * 7000 : 14_000 + Math.random() * 16_000);
			if (!on() || !lively || document.hidden) return;
			if (open > 0.5) {
				await shutFor();
				if (Math.random() < 0.2 && on()) await shutFor();
			} else {
				// Dreaming.
				for (const flutter of [1.2, 0.9, 1.12]) {
					lashes.target = flutter;
					await pause(110);
				}
				if (on()) lashes.target = open < 0.1 ? 1 : 0;
			}
		},
		// Along a line, and back to the start of the next.
		async reading(on) {
			for (const y of [-0.7, 0, 0.7]) {
				for (const x of [-2.8, -0.9, 0.9, 2.8]) {
					if (!on()) return;
					gaze.target = { x, y };
					await pause(150);
				}
			}
			if (on()) await shutFor(20);
		},
		async searching(on) {
			for (const [x, y, ms] of [[-3, 0, 520], [-1.6, -0.9, 300], [2.8, -0.4, 560], [2.4, 0.6, 340], [0, 0.9, 380]]) {
				if (!on()) return;
				gaze.target = { x, y };
				await pause(ms);
			}
			if (on()) await shutFor();
		},
		async dozing(on) {
			lift.target = 0.9;
			await pause(1700);
			if (!on()) return;
			lift.target = -0.4;
			await pause(1500);
			if (on() && Math.random() < 0.3) {
				lids.target = 0.16;
				await pause(260);
				if (on()) lids.target = open;
			}
		}
	};

	const REACTIONS: Record<Reaction, (on: () => boolean) => Promise<void>> = {
		blink: () => shutFor(),
		async glad() {
			if (open > 0.5) {
				void smile.set(1);
				lift.target = -1.2;
				await pause(160);
				lift.target = 0;
				await pause(640);
			} else {
				lashes.target = 2.2;
				lift.target = -3.4;
				await pause(150);
				lift.target = 0;
				await pause(260);
			}
		},
		async alarmed(on) {
			lids.target = open > 0.5 ? 1.16 : 0.85;
			lashes.target = 0;
			pupil.target = 0.62;
			await pause(260);
			for (const x of [-1.8, 1.8, -1.2, 0]) {
				if (!on()) return;
				gaze.target = { x, y: 0 };
				await pause(120);
			}
			await pause(420);
		}
	};

	async function live(first?: Reaction) {
		const mine = ++turn;
		const on = () => mine === turn;
		rest();
		if (calm()) return;
		if (first) {
			await REACTIONS[first](on);
			if (!on()) return;
			rest();
		}
		while (on() && (mood !== 'still' || lively)) await ROUNDS[mood](on);
	}

	export const react = (reaction: Reaction): void => void live(reaction);

	let greeted = false;
	$effect(() => {
		void [mood, lively, calm()];
		untrack(() => void live(greeted ? undefined : greet));
		greeted = true;
		return () => void turn++;
	});
	$effect(() => {
		const at = look ?? { x: 0, y: 0 };
		if (!glancing) void gaze.set(at, { instant: calm() });
	});
	// Opening and shutting does not interrupt what it is doing.
	$effect(() => {
		const options = { instant: calm() };
		void lids.set(open, options);
		void lashes.set(open < 0.1 ? 1 : 0, options);
	});

	let drawing: SVGSVGElement;
	onMount(() => {
		if (!lively || !matchMedia('(hover: hover)').matches) return;
		const follow = ({ clientX, clientY, pointerType }: PointerEvent) => {
			if (pointerType !== 'mouse' || mood !== 'still' || look || !wide || calm()) return;
			const box = drawing.getBoundingClientRect();
			const [x, y] = [clientX - box.x - box.width / 2, clientY - box.y - box.height / 2];
			// The further away, the further it turns, up to where the iris would leave the eye.
			const reach = 1 / Math.max(110, Math.hypot(x, y));
			gaze.target = { x: x * reach * 2.7, y: y * reach * 1.5 };
		};
		const away = () => (gaze.target = { x: 0, y: 0 });
		addEventListener('pointermove', follow, { passive: true });
		document.documentElement.addEventListener('pointerleave', away);
		return () => {
			removeEventListener('pointermove', follow);
			document.documentElement.removeEventListener('pointerleave', away);
		};
	});
</script>

<svg bind:this={drawing} class="mark" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" stroke-width={stroke} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
	<!-- Everything between the two lids, whichever side of the middle they are on. -->
	<clipPath id="{id}-in"><path d={upper + lower} clip-rule="evenodd" /></clipPath>
	<!-- With its lashes a shut eye reaches lower than an open one; this keeps both in the middle. -->
	<g transform="translate(0 {(lift.current - 0.5 * (1 - clamp(wide))).toFixed(2)})">
		{#if wide > 0.2}
			<g clip-path="url(#{id}-in)">
				<circle cx={(12 + gaze.current.x).toFixed(2)} cy={(12 + gaze.current.y + (1 - clamp(wide)) * 1.8).toFixed(2)} r={(IRIS * pupil.current * (0.5 + 0.5 * clamp(wide))).toFixed(2)} opacity={clamp(wide * 4 - 0.8) * clamp(1.4 - smile.current * 2)} />
			</g>
		{/if}
		{#each LASHES as d (d)}
			<path {d} opacity={clamp(1 - wide * 4) * clamp(lashes.current * 3)} transform="translate(12 2.6) scale({(0.84 + 0.16 * lashes.current).toFixed(3)}) translate(-12 -2.6)" />
		{/each}
		<path d={lower} />
		<path d={upper} />
	</g>
</svg>

<style>
	svg {
		overflow: visible;
	}
</style>
