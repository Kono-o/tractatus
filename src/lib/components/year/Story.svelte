<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { cubicIn } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Pause from '@lucide/svelte/icons/pause';
	import Play from '@lucide/svelte/icons/play';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Share from '@lucide/svelte/icons/share';
	import X from '@lucide/svelte/icons/x';
	import type { Year } from '$lib/api/schema';
	import { faceDye, quiet } from '$lib/marble';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import { yearly } from '$lib/stores/yearly.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { yearHref } from '$lib/links';
	import { buzz } from '$lib/touch';
	import { packed } from '$lib/dye';
	import { tint } from '$lib/stores/tint.svelte';
	import { dyeOn, inksOf, type Paper } from '$lib/sum';
	import { countPages, pagesOf } from '$lib/stores/pages.svelte';
	import { EVERY, POOLS, usualHour, guessOf, has, sayingOf, scenesOf, thinkerOf, withPages, type SceneId } from '$lib/year';
	import Avatar from '../Avatar.svelte';
	import Marble from '../Marble.svelte';
	import Authors from './Authors.svelte';
	import Best from './Best.svelte';
	import Blank from './Blank.svelte';
	import Card from './Card.svelte';
	import Wall from './Wall.svelte';
	import Books from './Books.svelte';
	import { Carrier } from './carry';
	import Company from './Company.svelte';
	import Confetti from './Confetti.svelte';
	import Counter from './Counter.svelte';
	import Fan from './Fan.svelte';
	import Guess from './Guess.svelte';
	import DayShelf from './DayShelf.svelte';
	import Opening from './Opening.svelte';
	import Others from './Others.svelte';
	import { portraitsOf, type Portrait } from '$lib/api/portraits';
	import { thanksFor } from '$lib/poster';
	import Poster from './Poster.svelte';
	import Records from './Records.svelte';
	import Ribbons from './Ribbons.svelte';
	import Sheet from './YearSheet.svelte';
	import Tower from './Tower.svelte';
	import Written from './Written.svelte';

	/**
	 * Somebody's year, one thing at a time. It goes on by itself, waits while it is held, and can be gone
	 * through with a tap, a swipe or the arrow keys. Always on black, whatever the app looks like.
	 */
	let { y: given, own, onclose, onnumbers }: { y: Year; own: boolean; onclose: () => void; /** To the page with all of it. */ onnumbers?: () => void } = $props();
	// Pages nobody entered are asked for, by the time the slides come that count them.
	$effect(() => void countPages(given.books.all));
	const y = $derived(withPages(given, pagesOf));

	/** A reader sees all of them of their own year. To others there is no use in the empty ones. */
	const scenes = $derived(own ? EVERY.filter((id) => id !== 'days' || y.days.calendar) : scenesOf(y));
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
	/** What all of it is printed on: the light the reader chose for the app, or the colours of their face. */
	const theirs = untrack(() => (own && tint.dye ? packed(tint.dye) : null));
	/** The last slide is in the colours of their face, painted or photographed, until they ask for others. */
	let picked = $state<Paper | null>(null);
	const paper = $derived<Paper>(picked ?? (id === 'sum' ? 'own' : (theirs ?? 'own')));
	const seed = $derived(y.reader.avatarSeed || y.reader.userId);
	const dye = $derived(dyeOn(paper) ?? dyeOf(y.reader.avatarUrl) ?? (id === 'sum' ? faceDye(seed) : null));
	const inks = $derived(inksOf(paper, seed, dye));
	const thinker = $derived(thinkerOf(y));
	const LONG: Partial<Record<SceneId, number>> = { open: 6000, books: 7600, pages: 7600, time: 7400, author: 8200, records: 8000, days: 7600, best: 8000, thinker: 8600, people: 7600 };
	const long = $derived(asking ? 12000 : (LONG[id] ?? 6800));

	/** Stopped by a button, or for as long as a finger is down. */
	let hidden = $state(true);
	onMount(() => {
		const sync = () => { hidden = document.hidden; };
		sync();
		document.addEventListener('visibilitychange', sync);
		return () => document.removeEventListener('visibilitychange', sync);
	});
	$effect(() => {
		if (own && !hidden && at > 0 && y.year) yearly.watched(y.year);
	});
	let paused = $state(false);
	let held = $state(false);
	let sharing = $state(false);
	let way = $state(1);
	/** Goes up when the same slide is to be seen from its start. */
	let round = $state(0);
	const last = $derived(at >= scenes.length - 1);

	/* ── Between two slides ── */
	const carrier = new Carrier();
	let stage = $state<HTMLElement>();
	/** Where a finger or the pointer last was. The paper is stirred from there. */
	let touched = $state('50% 30%');
	const pool = $derived(POOLS[id]);
	/** The first and the last are on the very sheet their face is cut from. */
	const sheet = $derived(id === 'open' || id === 'sum' ? seed : `${seed} ${id}`);

	function tell(answer: string | null) {
		if (!asking) return;
		carrier.note(stage);
		guess = answer;
		told = true;
		way = 1;
	}
	function go(by: number): void {
		if (by > 0 && asking) return tell(null);
		const next = at + by;
		if (next >= scenes.length) return;
		way = by;
		carrier.note(stage);
		if (next < 0) return void round++;
		at = next;
		buzz('tick');
	}
	function again(): void {
		way = -1;
		carrier.note(stage);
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
		touched = `${((event.clientX / innerWidth) * 100).toFixed(0)}% ${((event.clientY / innerHeight) * 100).toFixed(0)}%`;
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
	// The faces of the writers are there by the time anybody gets to it.
	let faces = $state.raw<Portrait[]>([]);
	onMount(() => void portraitsOf(y.books.topAuthors.slice(0, 5).map(({ author }) => author)).then((found) => (faces = found)));
	const credits = $derived(id === 'thinker' ? thinker && thanksFor(thinker, []) : id === 'author' && !asking && faces.length ? thanksFor(null, faces.flatMap(({ credit }) => credit ?? [])) : null);
	// A page behind it that was scrolled would let the phone's bars come and go.
	onMount(() => {
		document.documentElement.classList.add('held');
		return () => document.documentElement.classList.remove('held');
	});

	const calm = () => prefersReducedMotion.current;
	/** It is turned over like a page, and what was behind it has begun already. */
	const leave = (_: Element) => ({ duration: calm() ? 0 : 340, easing: cubicIn, css: (t: number, u: number) => `opacity:${t};transform:perspective(1400px) translateX(${u * -26 * untrack(() => way)}%) rotateY(${u * -32 * untrack(() => way)}deg);transform-origin:${untrack(() => way) > 0 ? 0 : 100}% 50%` });
	/** Words come in one line after the other. */
	const line = (i: number) => `animation-delay:${0.2 + i * 0.08}s`;
	/** So that a long number stays on the screen. */
	const digits = $derived(say.n?.toLocaleString('en-GB').length ?? 1);
	const named = $derived(id === 'author');
	/** Those that show the same thing without anything in it. The rest look as they always do. */
	const blank = $derived(['books', 'pages', 'author', 'best', 'records', 'read'].includes(id) && !has(y, id));
</script>

<svelte:window onkeydown={key} />

<!-- The keyboard has its own way through, above. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={['story dark', { held }]} onpointerdown={press} onpointermove={drag} onpointerup={lift} onpointercancel={lift} oncontextmenu={(e) => held && e.preventDefault()}
	style:translate={pulled ? `0 ${pulled * 0.6}px` : undefined} style:--long="{long}ms">
	<div class="glow" style:--x="{pool[0]}%" style:--y="{pool[1]}%" style:--size={pool[2]} style:--share={pool[3]}><div class="pool"><Marble seed={sheet} dye={dye ?? quiet(sheet)} from={touched} /></div></div>

	<header>
		<div class="bars" aria-hidden="true">
			{#each scenes as scene, i (scene)}
				<i class={{ gone: i < at, now: i === at }}>{#if i === at}{#key `${round} ${told}`}<b class={{ wait: hidden || paused || held || sharing || last }} onanimationend={() => !calm() && go(1)}></b>{/key}{/if}</i>
			{/each}
		</div>
		<div class="top">
			<span class={['whose', { whole: id === 'sum', gone: id === 'open' }]} style:--len={Math.max(6, y.reader.username.length * 0.52)}><Avatar of={y.reader} size={44} eager /><b>@{y.reader.username}</b> {y.year}</span>
			{#if !last && !calm()}<button type="button" class="iconbtn" aria-label={paused ? 'Go on' : 'Pause'} onclick={() => (paused = !paused)}>{#if paused}<Play size={19} />{:else}<Pause size={19} />{/if}</button>{/if}
			<button type="button" class="iconbtn" aria-label="Close" onclick={onclose}><X size={21} /></button>
		</div>
	</header>

	<div class="stage" bind:this={stage}>
		{#key `${id} ${round} ${asking}`}
			<section class={['slide', id, { asking, bare: say.n === undefined && !say.of && id !== 'open' }]} aria-label="{say.name}, {at + 1} of {scenes.length}" {@attach carrier.arrive} out:leave>
				{#if id !== 'sum'}
					<div class="words" aria-live="polite">
						<p class="lead" style={line(0)}>{say.lead}</p>
						{#if say.n !== undefined}<p class="n" style="{line(1)};--digits:{digits}"><Counter to={say.n} delay={200} /></p>{/if}
						{#if say.of}<p class={named ? 'n named' : id === 'hour' ? 'n' : 'of'} style="{line(2)};--digits:{id === 'hour' ? 5 : Math.max(...say.of.split(' ').map((w) => w.length))}">{say.of}</p>{/if}
						{#if say.line}<p class="line" style={line(id === 'author' ? 4 : 9)}>{say.line}</p>{/if}
					</div>
				{/if}
				<div class="art">
					{#if id === 'open'}<Opening {y} dye={dye ?? quiet(seed)} {inks} />
					{:else if blank}<Blank of={id} />
					{:else if id === 'time'}<Ribbons {y} {inks} />
					{:else if id === 'books'}{#if y.books.all.length > 4}<Books books={y.books.all} best={y.books.best} />{:else}<Fan books={y.books.all} />{/if}
					{:else if id === 'pages'}<Tower books={y.books.all} pages={y.books.pages} ink={inks[2]} />
					{:else if id === 'author'}{#if asking && question}<Guess {y} {...question} ontold={tell} />{:else}{#if guess && guess === question?.right}<div class="party"><Confetti {inks} from={0.7} /></div>{/if}<Authors {y} {faces} {inks} />{/if}
					{:else if id === 'records'}<Records {y} {inks} />
					{:else if id === 'hour'}<DayShelf hours={y.days.hours} usual={usualHour(y)} books={y.books.all} ink={inks[1]} />
					{:else if id === 'best'}<Best books={y.books.best} ink={inks[0]} />
					{:else if id === 'read'}<Others {y} {inks} />
					{:else if id === 'wrote'}<Written {y} {inks} />
					{:else if id === 'people'}<Company {y} {own} {inks} />
					{:else if id === 'days'}<Wall {y} {inks} />
					{:else if id === 'thinker'}<Card {thinker} {inks} reader={y.reader} dye={dye ?? quiet(seed)} />
					{:else}<Poster {y} {inks} {faces} /><div class="party"><Confetti {inks} delay={1300} many={120} from={0.8} /></div>{/if}
				</div>
				{#if id === 'thinker' && thinker}<div class="because"><p>{thinker.because}</p><p>{thinker.fact}</p></div>{/if}
				{#if credits}<p class="credits">{credits}</p>{/if}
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
{#if sharing}<Sheet {y} {own} scene={id} {theirs} bind:paper={() => paper, (asked) => (picked = asked)} onclose={() => (sharing = false)} />{/if}

<style>
	:global(html:has(.story)) {
		scrollbar-gutter: auto;
		overflow: hidden;
	}
	.story {
		/* What things here are made of. */
		--weave: url('$lib/textures/cloth.png');
		--creases: url('$lib/textures/paper.png');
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
	/* Light on the paper, which moves on from slide to slide and is never quite still. */
	.glow {
		position: absolute;
		inset: 0;
		z-index: -1;
		animation: drift 17s ease-in-out infinite alternate;
	}
	.pool {
		position: absolute;
		inset: 4% -22%;
		transform: translate(var(--x), var(--y)) scale(var(--size));
		opacity: var(--share);
		mask: radial-gradient(50% 50%, rgb(0 0 0 / 1.000) 0%, rgb(0 0 0 / 0.974) 10%, rgb(0 0 0 / 0.899) 20%, rgb(0 0 0 / 0.783) 30%, rgb(0 0 0 / 0.640) 40%, rgb(0 0 0 / 0.486) 50%, rgb(0 0 0 / 0.338) 60%, rgb(0 0 0 / 0.210) 70%, rgb(0 0 0 / 0.110) 80%, rgb(0 0 0 / 0.041) 90%, rgb(0 0 0 / 0.000) 100%);
		transition: transform 1.4s var(--ease), opacity 1.1s ease-out;
	}
	@keyframes drift {
		from {
			transform: translate(-2.5%, -2%) rotate(-3deg);
		}
		to {
			transform: translate(2.5%, 2%) rotate(3deg) scale(1.06);
		}
	}
	.party {
		position: absolute;
		inset: -9rem calc(var(--pad) * -1) -5rem;
		z-index: 1;
		pointer-events: none;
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
		height: 3.25rem;
		margin-right: -0.625rem;
		font: 540 0.9375rem/1 var(--ui);
	}
	.whose {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		margin-right: auto;
	}
	.whose :global(.avatar) {
		width: 1.875rem;
		height: auto;
		aspect-ratio: 1;
		transition: width 0.6s var(--ease);
	}
	/* At the start it is written large below, and at the end it is here. */
	.whose.gone {
		visibility: hidden;
	}
	.whole {
		font-size: 1.125rem;
	}
	.whole :global(.avatar) {
		width: 2.5rem;
	}
	.whose b {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 460 1.375rem/1.3 var(--title);
		letter-spacing: -0.02em;
	}
	.whose.whole b {
		font-size: min(2rem, 58vw / var(--len));
	}
	.stage {
		--board: rgb(255 255 255 / 0.26);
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
		color: rgb(255 255 255 / 0.84);
		text-wrap: pretty;
	}
	.art {
		position: relative;
		container-type: size;
		min-height: 0;
	}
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
	/* Where nothing is counted, the words are what is large. */
	.bare .lead {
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
	.slide:has(> .credits) {
		padding-bottom: 2.25rem;
	}
	/* In the margin, where it is in nobody's way. */
	.credits {
		position: absolute;
		inset: auto var(--pad) 0.375rem;
		font: 450 0.5625rem/1.2 var(--ui);
		color: rgb(255 255 255 / 0.55);
		text-align: center;
		text-wrap: balance;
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
		.whose:not(.whole) b {
			font-size: 1.75rem;
		}
		.whole b {
			font-size: 2.75rem;
		}
		.pool {
			inset: -22% 4%;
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
		.bare .lead {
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
		.bars b,
		.glow {
			animation: none;
		}
	}
</style>
