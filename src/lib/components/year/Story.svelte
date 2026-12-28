<script lang="ts">
	import { onMount, untrack, type Component } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Pause from '@lucide/svelte/icons/pause';
	import Play from '@lucide/svelte/icons/play';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Share from '@lucide/svelte/icons/share';
	import X from '@lucide/svelte/icons/x';
	import type { Year } from '$lib/api/schema';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { yearHref } from '$lib/links';
	import { buzz } from '$lib/touch';
	import { PAPERS, type PaperId } from '$lib/sum';
	import { LIGHTS, guessOf, sayingOf, scenesOf, thinkerOf, type SceneId } from '$lib/year';
	import Light from '../Light.svelte';
	import Marble from '../Marble.svelte';
	import Authors from './Authors.svelte';
	import Best from './Best.svelte';
	import Card from './Card.svelte';
	import Clockface from './Clockface.svelte';
	import Company from './Company.svelte';
	import Counter from './Counter.svelte';
	import Fan from './Fan.svelte';
	import Guess from './Guess.svelte';
	import Hours from './Hours.svelte';
	import Months from './Months.svelte';
	import Opening from './Opening.svelte';
	import Others from './Others.svelte';
	import Poster from './Poster.svelte';
	import Records from './Records.svelte';
	import Sheet from './YearSheet.svelte';
	import Tower from './Tower.svelte';
	import Wall from './Wall.svelte';
	import Written from './Written.svelte';

	/**
	 * Somebody's year, one thing at a time. It goes on by itself, waits while it is held, and can be gone
	 * through with a tap, a swipe or the arrow keys. Always on black, whatever the app looks like.
	 */
	let { y, own, onclose, onnumbers }: { y: Year; own: boolean; onclose: () => void; /** To the page with all of it. */ onnumbers?: () => void } = $props();

	const scenes = $derived(scenesOf(y));
	let at = $state(0);
	const id = $derived(scenes[Math.min(at, scenes.length - 1)]);
	/** Whom they read most is asked before it is told, once, and only of the reader. */
	const question = $derived(own ? guessOf(y) : null);
	let guess = $state<string | null>(null);
	let told = $state(false);
	const asking = $derived(id === 'author' && question !== null && !told);
	const say = $derived.by(() => {
		const said = sayingOf(y, id, own);
		if (asking) return { name: said.name, lead: 'Who did you read most?' };
		return id === 'author' && guess ? { ...said, line: guess === question?.right ? 'You knew.' : `Not ${guess}, as you thought.` } : said;
	});
	/** What the last slide stands on. */
	let paper = $state<PaperId>('own');
	const thinker = $derived(thinkerOf(y));
	const LONG: Partial<Record<SceneId, number>> = { open: 5200, author: 8200, records: 8000, days: 7600, best: 8000, thinker: 8600, people: 7600 };
	const long = $derived(asking ? 12000 : (LONG[id] ?? 6800));

	/** Stopped by a button, or for as long as a finger is down. */
	let paused = $state(false);
	let held = $state(false);
	let sharing = $state(false);
	let way = $state(1);
	/** Goes up when the same slide is to be seen from its start. */
	let round = $state(0);
	const last = $derived(at >= scenes.length - 1);

	function tell(answer: string | null) {
		if (!asking) return;
		guess = answer;
		told = true;
		way = 1;
	}
	function go(by: number): void {
		if (by > 0 && asking) return tell(null);
		const next = at + by;
		if (next >= scenes.length) return;
		way = by;
		if (next < 0) return void round++;
		at = next;
		buzz('tick');
	}
	function again(): void {
		way = -1;
		paused = false;
		at = 0;
	}

	/* ── Under a finger ── */
	let down: { x: number; y: number; at: number } | null = null;
	let pulled = $state(0);
	let hold = 0;
	const control = (target: EventTarget | null) => (target as Element | null)?.closest('button, a, dialog');
	function press(event: PointerEvent) {
		if (event.button || control(event.target)) return;
		down = { x: event.clientX, y: event.clientY, at: event.timeStamp };
		hold = window.setTimeout(() => (held = true), 180);
	}
	function drag(event: PointerEvent) {
		if (!down || event.pointerType === 'mouse') return;
		const [dx, dy] = [event.clientX - down.x, event.clientY - down.y];
		if (dy > 12 && dy > Math.abs(dx) * 1.4) (pulled = dy), (held = true);
	}
	function lift(event: PointerEvent) {
		clearTimeout(hold);
		const from = down;
		down = null;
		held = false;
		const far = pulled;
		pulled = 0;
		if (!from || event.type === 'pointercancel') return;
		if (far > 130) return onclose();
		const dx = event.clientX - from.x;
		if (Math.abs(dx) > 44) return go(dx < 0 ? 1 : -1);
		if (far || event.timeStamp - from.at > 320) return;
		go(event.clientX < innerWidth / 3 ? -1 : 1);
	}
	function key(event: KeyboardEvent) {
		if (sharing || document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return;
		if (event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key === 'PageDown') go(1);
		else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp' || event.key === 'PageUp') go(-1);
		else if (event.key === ' ' && !control(event.target)) paused = !paused;
		else if (event.key === 'Escape') onclose();
		else if (event.key === 'Home') again();
		else if (event.key === 'End') at = scenes.length - 1;
		else return;
		event.preventDefault();
	}
	onMount(() => dialogs.register(() => onclose()));
	// A page behind it that was scrolled would let the phone's bars come and go.
	onMount(() => {
		document.documentElement.classList.add('held');
		return () => document.documentElement.classList.remove('held');
	});

	const calm = () => prefersReducedMotion.current;
	const enter = (_: Element) => ({ duration: calm() ? 0 : 520, easing: cubicOut, css: (t: number, u: number) => `opacity:${t};transform:translateX(${u * 44 * untrack(() => way)}px)` });
	const leave = (_: Element) => ({ duration: calm() ? 0 : 240, easing: cubicOut, css: (t: number, u: number) => `opacity:${t * t};transform:translateX(${u * -30 * untrack(() => way)}px)` });
	/** Words come in one line after the other. */
	const line = (i: number) => `animation-delay:${0.08 + i * 0.09}s`;
	/** So that a long number stays on the screen. */
	const digits = $derived(say.n?.toLocaleString('en-GB').length ?? 1);
	const named = $derived(id === 'author');
</script>

<svelte:window onkeydown={key} />

<!-- The keyboard has its own way through, above. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={['story dark', { held }]} onpointerdown={press} onpointermove={drag} onpointerup={lift} onpointercancel={lift} oncontextmenu={(e) => held && e.preventDefault()}
	style:translate={pulled ? `0 ${pulled * 0.6}px` : undefined} style:--long="{long}ms">
	<div class="glow"><Light lit={{ mood: LIGHTS[id], strength: 1 }} night /></div>
	{#if id === 'sum'}<div class="hung" transition:fade={{ duration: calm() ? 0 : 700 }}><Marble seed={y.reader.avatarSeed || y.reader.userId} dye={PAPERS[paper].dye ?? dyeOf(y.reader.avatarUrl)} from="50% 100%" /></div>{/if}

	<header>
		<div class="bars" aria-hidden="true">
			{#each scenes as scene, i (scene)}
				<i class={{ gone: i < at, now: i === at }}>{#if i === at}{#key `${round} ${told}`}<b class={{ wait: paused || held || sharing || last }} onanimationend={() => !calm() && go(1)}></b>{/key}{/if}</i>
			{/each}
		</div>
		<div class="top">
			<span>{own ? `Your ${y.year}` : `@${y.reader.username}, ${y.year}`}</span>
			{#if !last && !calm()}<button type="button" class="iconbtn" aria-label={paused ? 'Go on' : 'Pause'} onclick={() => (paused = !paused)}>{#if paused}<Play size={19} />{:else}<Pause size={19} />{/if}</button>{/if}
			<button type="button" class="iconbtn" aria-label="Close" onclick={onclose}><X size={21} /></button>
		</div>
	</header>

	<div class="stage">
		{#key `${id} ${round} ${asking}`}
			<section class={['slide', id, { asking }]} aria-label="{say.name}, {at + 1} of {scenes.length}" in:enter out:leave>
				{#if id !== 'sum'}
					<div class="words" aria-live="polite">
						<p class="lead" style={line(0)}>{say.lead}</p>
						{#if say.n !== undefined}<p class="n" style="{line(1)};--digits:{digits}"><Counter to={say.n} delay={200} /></p>{/if}
						{#if say.of}<p class={named ? 'n named' : id === 'hour' ? 'n' : 'of'} style="{line(2)};--digits:{id === 'hour' ? 5 : Math.max(...say.of.split(' ').map((w) => w.length))}">{say.of}</p>{/if}
						{#if say.line}<p class="line" style={line(id === 'author' ? 4 : 9)}>{say.line}</p>{/if}
					</div>
				{/if}
				<div class="art">
					{#if id === 'open'}<Opening {y} />
					{:else if id === 'time'}<Hours {y} />
					{:else if id === 'books'}{#if y.books.all.length > 5}<Wall books={y.books.all} />{:else}<Fan books={y.books.all} />{/if}
					{:else if id === 'pages'}<Tower books={y.books.all} pages={y.books.pages} />
					{:else if id === 'author'}{#if asking && question}<Guess {y} {...question} ontold={tell} />{:else}<Authors {y} />{/if}
					{:else if id === 'records'}<Records {y} />
					{:else if id === 'hour'}<Clockface {y} />
					{:else if id === 'best'}<Best books={y.books.best} />
					{:else if id === 'read'}<Others {y} />
					{:else if id === 'wrote'}<Written {y} />
					{:else if id === 'people'}<Company {y} {own} />
					{:else if id === 'days'}<div class="calendar" data-hue="butter"><Months year={y.year!} calendar={y.days.calendar!} /></div>
					{:else if id === 'thinker' && thinker}<Card {thinker} reader={y.reader} />
					{:else}<Poster {y} {paper} />{/if}
				</div>
				{#if id === 'thinker' && thinker}<div class="because"><p>{thinker.because}</p><p>{thinker.fact}</p></div>{/if}
			</section>
		{/key}
	</div>

	<footer>
		<button type="button" class="btn arrow" aria-label="Back" disabled={!at} onclick={() => go(-1)}><ArrowLeft size={20} /></button>
		{#if last}
			<button type="button" class="btn again" onclick={again}><RotateCcw size={17} /><span>Again</span></button>
			{#if onnumbers}<button type="button" class="btn" onclick={onnumbers}>All stats</button>{/if}
			<button type="button" class={['btn', { 'btn--primary': own }]} onclick={() => (sharing = true)}><Share size={17} />Share</button>
			{#if !own}<a class="btn btn--primary" href={yearHref(y.year!)}>See yours</a>{/if}
		{:else}
			<button type="button" class="btn" onclick={() => (sharing = true)}><Share size={17} />Share</button>
		{/if}
		<button type="button" class="btn arrow" aria-label="Next" disabled={last} onclick={() => go(1)}><ArrowRight size={20} /></button>
	</footer>
</div>
{#if sharing}<Sheet {y} {own} scene={id} bind:paper onclose={() => (sharing = false)} />{/if}

<style>
	:global(html:has(.story)) {
		scrollbar-gutter: auto;
		overflow: hidden;
	}
	.story {
		position: fixed;
		inset: 0;
		z-index: 30;
		isolation: isolate;
		display: grid;
		grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr);
		background: #000;
		color: var(--ink);
		overflow: hidden;
		user-select: none;
		-webkit-touch-callout: none;
		touch-action: none;
		transition: translate 0.35s var(--ease);
	}
	.story.held {
		transition: none;
	}
	.glow {
		position: absolute;
		inset: 0;
		z-index: -1;
	}
	.glow :global(.light) {
		height: 62%;
	}
	.hung {
		position: absolute;
		inset: 0 0 auto;
		height: 62%;
		z-index: -1;
		background: #000;
		filter: brightness(0.8);
		mask: radial-gradient(105% 100% at 50% 0, #000 30%, transparent);
	}
	header {
		z-index: 2;
		padding: calc(var(--safe-top) + 0.625rem) var(--pad) 0;
	}
	.bars {
		display: flex;
		gap: 0.25rem;
	}
	.bars i {
		flex: 1;
		height: 3px;
		border-radius: 3px;
		background: rgb(255 255 255 / 0.26);
		overflow: hidden;
	}
	.bars .gone {
		background: #fff;
	}
	.bars b {
		display: block;
		height: 100%;
		border-radius: 3px;
		background: #fff;
		transform-origin: left;
		animation: due var(--long) linear both;
	}
	.bars .wait {
		animation-play-state: paused;
	}
	.bars .now:last-child b {
		animation: none;
	}
	.top {
		display: flex;
		align-items: center;
		height: 2.75rem;
		margin-right: -0.625rem;
		font: 540 0.9375rem/1 var(--ui);
	}
	.top span {
		margin-right: auto;
	}
	.stage {
		position: relative;
	}
	.slide {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template: auto minmax(0, 1fr) / minmax(0, 1fr);
		gap: clamp(1rem, 3dvh, 1.75rem);
		padding: 0.5rem var(--pad) 1rem;
	}
	.words {
		container-type: inline-size;
	}
	.words > p {
		animation: line-in 0.7s var(--ease) backwards;
	}
	.lead {
		font: 420 1.375rem/1.2 var(--title);
		letter-spacing: -0.012em;
	}
	.n {
		margin: 0.09em 0 -0.05em -0.04em;
		font: 380 min(8.5rem, 178cqi / (var(--digits) + 0.6), 21dvh) / 0.88 var(--title);
		letter-spacing: -0.055em;
	}
	.n.named {
		font-size: min(5rem, 186cqi / (var(--digits) + 0.8), 12dvh);
		font-weight: 420;
		line-height: 0.94;
		letter-spacing: -0.04em;
		margin-block: 0.14em 0.1em;
		text-wrap: balance;
	}
	.of {
		font: 420 1.625rem/1.12 var(--title);
		letter-spacing: -0.02em;
		text-wrap: balance;
	}
	.line {
		margin-top: 0.5rem;
		font: 1.125rem/1.35 var(--text);
		color: var(--muted);
		text-wrap: pretty;
	}
	.art {
		position: relative;
		container-type: size;
		min-height: 0;
	}
	.books .art,
	.open .art {
		margin-inline: calc(var(--pad) * -1);
	}
	.open .words {
		text-align: center;
	}
	.pages .art {
		margin-bottom: 0.5rem;
	}
	.sum {
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
	}
	.calendar {
		--quiet: #1d1d21;
		position: absolute;
		inset: 0;
		display: grid;
		align-content: center;
		width: min(100%, 78cqh);
		margin-inline: auto;
	}
	/* Where nothing is counted, the words are what is large. */
	:is(.best, .records, .asking, .thinker) .lead {
		font-size: 2.125rem;
		line-height: 1.05;
		letter-spacing: -0.03em;
		text-wrap: balance;
	}
	.thinker {
		grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr);
	}
	.because {
		display: grid;
		gap: 0.25rem;
		text-align: center;
		font: 1.0625rem/1.35 var(--text);
		color: var(--muted);
		text-wrap: pretty;
		animation: fade-in 0.7s 1.9s backwards;
	}
	.because p:first-child {
		color: var(--ink);
	}
	footer {
		z-index: 2;
		display: flex;
		justify-content: center;
		gap: 0.5rem;
		padding: 0.25rem var(--pad) calc(var(--safe-bottom) + 0.875rem);
	}
	footer .btn {
		min-height: 2.875rem;
	}
	.arrow {
		display: none;
	}
	@media (max-width: 859px) {
		/* The three at the end share a phone's width. */
		.again {
			padding-inline: 0.9375rem;
		}
		.again span {
			position: absolute;
			clip-path: inset(50%);
		}
		footer .btn--primary {
			flex: 0 1 9rem;
		}
	}
	@media (min-width: 860px) {
		header {
			width: 100%;
			max-width: 78rem;
			margin-inline: auto;
			padding-inline: 2.5rem;
		}
		.glow :global(.light) {
			height: 78%;
		}
		.slide {
			grid-template: minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1.12fr);
			align-items: center;
			gap: clamp(2rem, 5vw, 5.5rem);
			max-width: 78rem;
			margin-inline: auto;
			padding: 1rem 2.5rem;
		}
		.art {
			height: 100%;
		}
		.lead {
			font-size: 1.875rem;
		}
		.n {
			font-size: min(13rem, 178cqi / (var(--digits) + 0.6));
		}
		.n.named {
			font-size: min(6.5rem, 180cqi / (var(--digits) + 0.8));
		}
		.of {
			font-size: 2.375rem;
		}
		.line,
		.because {
			margin-top: 1rem;
			max-width: 26rem;
			font-size: 1.375rem;
		}
		:is(.best, .records, .asking, .thinker) .lead {
			font-size: 4rem;
			max-width: 8em;
		}
		.thinker {
			grid-template-rows: minmax(0, 1fr) auto auto minmax(0, 1fr);
			row-gap: 0;
		}
		.thinker .words {
			grid-area: 2 / 1;
		}
		.thinker .because {
			grid-area: 3 / 1;
			text-align: left;
		}
		.thinker .art {
			grid-area: 1 / 2 / 5 / 2;
		}
		.books .art {
			margin-inline: 0;
		}
		.open {
			grid-template: auto minmax(0, 1fr) / minmax(0, 1fr);
			gap: 0;
		}
		.open .art {
			width: 100%;
			height: 100%;
			margin: 0;
		}
		.sum {
			grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		}
		.calendar {
			--across: 4;
			--gap: 1.75rem 2rem;
			width: min(100%, 118cqh);
		}
		.arrow {
			display: inline-grid;
			place-items: center;
			width: 2.875rem;
			padding: 0;
			border-radius: 50%;
		}
		footer {
			padding-bottom: 1.75rem;
		}
	}
	@keyframes due {
		from { transform: scaleX(0); }
	}
	@keyframes line-in {
		from {
			opacity: 0;
			transform: translateY(20px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bars b {
			animation: none;
		}
	}
</style>
