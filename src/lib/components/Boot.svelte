<script lang="ts">
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { wakeUp } from '$lib/native';
	import { light } from '$lib/stores/light.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import Eye from './Eye.svelte';

	/**
	 * The app wakes. It begins with the very picture the phone shows while it starts: the shut eye on
	 * black. That opens and the light comes up behind it, or by day spreads out of it, and the eye goes to
	 * its place in the name while the page rises underneath. `ready` is whether there is anything to see yet.
	 * With `stay` it is left in the middle of the screen, for what comes next to begin with.
	 */
	let { ready, stay, onend }: { ready: boolean; stay?: () => Promise<boolean>; onend: () => void } = $props();

	/** As large as on the phone's own screen. See splash_eye.xml, which scripts/icons.ts draws. */
	const SIZE = 137.5;
	const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
	let open = $state(0);
	let mood = $state<'still' | 'reading'>('still');
	/** The day has come up all round the eye, which is dark on it from then on. */
	let day = $state(false);
	let night: HTMLElement;
	let dawn = $state<HTMLElement>();
	let eye: HTMLElement;

	const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
	const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));
	const rise = (el: Element, y: number, delay: number, duration = 520) =>
		el.animate([{ opacity: 0, transform: `translate3d(0, ${y}px, 0)` }, { opacity: 1, transform: 'none' }], { duration, delay, easing: EASE, fill: 'backwards' });

	async function wake() {
		await Promise.race([document.fonts?.ready, pause(300)]);
		await frame();
		await frame();
		void wakeUp();
		if (prefersReducedMotion.current) return;
		await pause(90);
		open = 1;
		light.swell();
		if (dawn) {
			await dawn.animate([{ clipPath: 'circle(0 at 50% 50%)' }, { clipPath: 'circle(72% at 50% 50%)' }], { duration: 560, delay: 150, easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'both' }).finished;
			day = true;
			night.style.opacity = '0';
			dawn.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'both' });
		} else {
			night.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 620, delay: 160, easing: 'ease-in-out', fill: 'both' });
			await pause(430);
		}
		if (await stay?.()) return;
		// It has a look around if there is nothing to see yet, but not for long.
		if (!ready) {
			mood = 'reading';
			for (let waited = 0; !ready && waited < 900; waited += 60) await pause(60);
			mood = 'still';
		}
		const place = document.querySelector<HTMLElement>('.logo button svg');
		const to = place?.getBoundingClientRect();
		if (!place || !to?.width) return;
		const from = eye.getBoundingClientRect();
		open = theme.light ? 1 : 0;
		const bar = [...document.querySelectorAll('.logo a, header nav, header .end')];
		const parts = [...document.querySelectorAll('main > .shell, main > div > *')].flatMap((part) => (part.matches('.shell') && part.children.length > 1 ? [...part.children] : [part]));
		bar.forEach((el, i) => rise(el, 0, 200 + i * 60));
		parts.slice(0, 8).forEach((el, i) => rise(el, 22 + i * 4, 60 + i * 55, 600));
		document.querySelectorAll('.tabbar').forEach((el) => rise(el, 28, 160, 560));
		root.classList.replace('booting', 'landing');
		await eye.animate(
			[{ transform: 'none' }, { transform: `translate3d(${to.x + to.width / 2 - from.x - from.width / 2}px, ${to.y + to.height / 2 - from.y - from.height / 2}px, 0) scale(${to.width / from.width})` }],
			{ duration: 560, easing: 'cubic-bezier(0.6, 0, 0.16, 1)', fill: 'forwards' }
		).finished.catch(() => {});
	}

	let root: HTMLElement;
	onMount(() => {
		root = document.documentElement;
		root.classList.add('booting');
		void wake().catch(() => {}).finally(() => {
			root.classList.remove('booting', 'landing');
			onend();
		});
		return () => root.classList.remove('booting');
	});
</script>

<div class="boot" aria-hidden="true">
	<div class="night" bind:this={night}></div>
	{#if theme.light}<div class="dawn" bind:this={dawn}>{#if !day}<div class="eye"><Eye {open} size={SIZE} /></div>{/if}</div>{/if}
	<div class={['eye', { day }]} bind:this={eye}><Eye {open} {mood} size={SIZE} /></div>
</div>

<style>
	.boot {
		position: fixed;
		inset: 0;
		z-index: 90;
	}
	.night,
	.dawn {
		position: absolute;
		inset: 0;
		background: #000;
	}
	.dawn {
		z-index: 1;
		background: var(--bg);
		color: var(--ink);
		clip-path: circle(0);
	}
	/* The splash screen has it a hair above the middle. */
	.eye {
		position: absolute;
		inset: calc(50% - 1.3px) auto auto 50%;
		width: 137.5px;
		height: 137.5px;
		translate: -50% -50%;
		will-change: transform;
	}
	.boot > .eye {
		color: #fff;
	}
	.boot > .day {
		z-index: 1;
		color: var(--ink);
	}
	/* Nothing to see before it has woken, and no eye in the name until it has arrived there. */
	:global(html.booting :is(.app, .tabbar)),
	:global(html.landing .logo button) {
		opacity: 0;
	}
</style>
