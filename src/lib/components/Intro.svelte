<script lang="ts">
	import { onMount } from 'svelte';
	import { cubicInOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MOODS } from '$lib/light';
	import { met } from '$lib/met';
	import { modal } from '$lib/modal';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { light } from '$lib/stores/light.svelte';
	import Eye from './Eye.svelte';
	import Light from './Light.svelte';
	import Scene from './Scene.svelte';

	/** The first time the app is opened: what it is for, in three pictures that can be swiped, and the way in. */
	let { onend }: { onend: () => void } = $props();

	const PAGES = [
		{ title: 'Every book you read', body: 'Rate it, say a word about it, and the year fills up by itself.', mood: MOODS.diary },
		{ title: 'And what you made of it', body: 'Write essays in an editor that keeps out of the way. They stay yours until you publish them.', mood: MOODS.essays },
		{ title: 'In good company', body: 'Follow a few readers, and what they write and finish gathers in your feed, newest first.', mood: MOODS.people }
	];
	const SCENES = ['books', 'essay', 'readers'] as const;
	let at = $state(0);
	let strip: HTMLElement;
	/** It turns by itself until somebody has turned it. */
	let touched = $state(false);

	const show = (i: number) => strip.scrollTo({ left: i * strip.clientWidth, behavior: prefersReducedMotion.current ? 'instant' : 'smooth' });
	$effect(() => {
		if (touched || prefersReducedMotion.current) return;
		const timer = setTimeout(() => show((at + 1) % PAGES.length), 5200);
		return () => clearTimeout(timer);
	});
	onMount(met);

	function enter(join?: boolean) {
		light.swell();
		onend();
		if (join !== undefined) dialogs.signIn = { reason: '', join };
	}
	const lift = (_: Element) => ({ duration: prefersReducedMotion.current ? 0 : 480, easing: cubicInOut, css: (t: number, u: number) => `opacity:${Math.min(1, t * 1.6)};transform:translateY(${u * -7}%) scale(${1 + u * 0.04})` });
</script>

<dialog
	{@attach modal(() => enter())}
	aria-label="Tractatus"
	oncancel={(e) => {
		e.preventDefault();
		enter();
	}}
>
	<!-- Opened by nobody's hand, so no button should look chosen. -->
	<div class="page" tabindex="-1" data-autofocus out:lift|global>
		<Light lit={{ mood: PAGES[at].mood, strength: 1 }} />
		<header><Eye open={1} from={0} lively greet="glad" size={26} /><b>Tractatus</b><button type="button" class="btn btn--quiet" onclick={() => enter()}>Look around</button></header>

		<div class="strip" bind:this={strip} role="group" aria-label="What it is for" onpointerdown={() => (touched = true)}
			onscroll={(e) => (at = Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
			{#each PAGES as { title, body }, i (title)}
				<section class={{ on: at === i }} aria-label={title}>
					<Scene of={SCENES[i]} on={at === i} />
					<h2>{title}</h2>
					<p>{body}</p>
				</section>
			{/each}
		</div>

		<div class="dots">{#each PAGES as { title }, i (title)}<button type="button" class={{ on: at === i, by: !touched }} aria-label={title} aria-current={at === i ? 'true' : undefined} onclick={() => ((touched = true), show(i))}></button>{/each}</div>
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
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template: auto minmax(0, 1fr) auto auto / minmax(0, 1fr);
		height: 100%;
		padding-top: var(--safe-top);
		background: var(--bg);
		outline: none;
		animation: fade-in 0.45s;
	}
	header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		height: var(--header-h);
		padding-inline: var(--pad) calc(var(--pad) - 0.75rem);
	}
	header b {
		font: 420 1.25rem/1 var(--title);
		letter-spacing: -0.02em;
	}
	header .btn {
		margin-left: auto;
	}
	.strip {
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
		grid-template-rows: minmax(0, 1fr) auto auto;
		scroll-snap-align: start;
		scroll-snap-stop: always;
		padding-inline: var(--pad);
		text-align: center;
	}
	h2 {
		font-size: clamp(2rem, 1.4rem + 3.2vw, 2.75rem);
		font-weight: 370;
		line-height: 1.04;
		letter-spacing: -0.03em;
	}
	p {
		max-width: 24rem;
		min-height: 4.5em;
		margin: 0.75rem auto 0;
		font: 400 1.0625rem/1.45 var(--text);
		color: var(--muted);
		text-wrap: balance;
	}
	/* The words follow the picture they belong to. */
	section > :is(h2, p) {
		opacity: 0;
		translate: 0 14px;
		transition: opacity 0.3s, translate 0.3s var(--ease);
	}
	.on > :is(h2, p) {
		opacity: 1;
		translate: 0 0;
		transition: opacity 0.6s 0.1s, translate 0.7s 0.1s var(--ease);
	}
	.on > p {
		transition-delay: 0.18s;
	}
	.dots {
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
	/* It fills until the next one is due. */
	@media (prefers-reduced-motion: no-preference) {
		.dots .on.by::before {
			animation: due 5.2s linear;
		}
	}
	@keyframes due {
		from { background-size: 0 100%; }
	}
	footer {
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
</style>
