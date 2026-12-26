<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Download from '@lucide/svelte/icons/download';
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { bytes } from '$lib/format';
	import { LATEST } from '$lib/maker';
	import { swap, unfold } from '$lib/motion';
	import { APP_CODE } from '$lib/site';
	import { buzz, toss } from '$lib/touch';
	import Eye from '$lib/components/Eye.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Rehearsal, { type Act } from '$lib/components/Rehearsal.svelte';
	import type { Release } from './+page';

	let { data } = $props();

	/** Known only once the page runs. Until then it speaks to everyone. */
	let device = $state<'android' | 'apple' | 'other'>('other');
	/** The download has been started, and what is left to do comes to the front. */
	let started = $state(false);
	/** Which of the three steps the phone is showing, or none: then it shows the app. */
	let at = $state(-1);
	/** Someone wants to see one of them, so it no longer goes on by itself. */
	let chosen = $state(false);
	const ACTS: Act[] = ['fetch', 'open', 'install'];
	const act = $derived(ACTS[at] ?? 'app');
	let phone = $state<HTMLElement>();
	let icon = $state<HTMLElement>();

	// The last one ends in the app, where there is more to look at.
	const LASTS = [5200, 5200, 12_000];
	$effect(() => {
		if (!started || chosen || at < 0) return;
		const timer = setTimeout(() => (at = (at + 1) % ACTS.length), LASTS[at]);
		return () => clearTimeout(timer);
	});

	/** The browser does the fetching. What is seen of it is the app going from the button into the phone. */
	async function start(event: MouseEvent) {
		buzz('done');
		await toss(icon, event.currentTarget as Element, phone);
		started = true;
		at = 0;
	}
	function show(i: number) {
		chosen = true;
		at = i;
	}
	onMount(() => {
		const { userAgent, maxTouchPoints } = navigator;
		device = /android/i.test(userAgent) ? 'android' : /iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && maxTouchPoints > 1) ? 'apple' : 'other';
	});
</script>

{#snippet get(release: Release | null)}
	<!-- Without a release at hand this is GitHub's page of it, where the file is at the bottom. -->
	<a class="btn btn--primary" href={release?.url ?? LATEST} target={release ? undefined : '_blank'} rel="noopener" onclick={(e) => release && start(e)}><Download size={18} />{release ? 'Download' : 'Get it on GitHub'}</a>
	<p class="which">
		{#if release}Version {release.version}, {bytes(release.size)}. <a class="link" href={LATEST} target="_blank" rel="noopener">What is new</a>{:else}The newest version, for Android 7 and later.{/if}
	</p>
{/snippet}

{#snippet steps()}
	<ol class={{ started, chosen }} style:--at={at}>
		{#each [
			['Download it', 'It comes from GitHub, where the app is made. If your browser asks whether to keep the file, keep it.'],
			['Open the file', 'Tap it in your notifications or downloads. The first time, Android asks you to allow installs from your browser. Allow it and go back.'],
			['Install, and sign in', 'With the name and password you have here. From then on the app fetches its own updates.']
		] as [name, how], i (name)}
			<li class={{ now: at === i, past: at > i }} style:--lasts="{LASTS[i]}ms" style:--i={i}>
				<!-- Once it has begun only the one at hand is told in full, and all three fit on a phone. -->
				<button type="button" aria-current={at === i ? 'step' : undefined} aria-expanded={started ? at === i : undefined} onclick={() => show(i)}>
					<b>{name}</b>{#if !started || at === i}<span transition:unfold={{ duration: 420 }}>{how}</span>{/if}
				</button>
			</li>
		{/each}
	</ol>
{/snippet}

<Meta title="Tractatus for Android" image="/api/og?of=app" description="Everything here, on your home screen. It opens at once and keeps itself up to date." />

<div class={['shell', 'page', { started }]}>
	<div class="stage" bind:this={phone}><Rehearsal {act} /></div>
	<div class="words">
		{#if !started}
			<header out:swap={{ duration: 200, y: -10 }}>
				<h1>Tractatus for Android</h1>
				<p class="lead">Everything here, on your home screen. It opens at once, and keeps itself up to date.</p>
				{#if device === 'apple'}
					<p class="note">There is no app for iPhone or iPad yet. The website does the same there: Share, then Add to Home Screen, gives it a place of its own.</p>
				{:else}
					<div class="get">
						{#await data.release}{@render get(null)}{:then release}{@render get(release)}{/await}
					</div>
				{/if}
			</header>
		{:else}
			<!-- The same three steps as below, now that they are the only thing left to do. -->
			<section aria-live="polite" in:swap={{ duration: 480, y: 18 }}>
				<h1>On its way</h1>
				{@render steps()}
				{#await data.release then release}<p class="which">Nothing happened? <a class="link" href={release?.url ?? LATEST} rel="noopener">Download it again</a></p>{/await}
			</section>
		{/if}
	</div>

	{#if device !== 'apple'}
		{#if !started}<div class="how">{@render steps()}</div>{/if}
		<figure>
			<svg viewBox="-2 -2 33 33" role="img" aria-label="QR code that leads to this page">
				<path class="dots" d={APP_CODE} transform="translate(.5 .5)" />
				{#each [[0, 0], [22, 0], [0, 22]] as [x, y] (`${x} ${y}`)}
					<rect x={x + 0.5} y={y + 0.5} width="6" height="6" rx="1.9" /><rect class="full" x={x + 2} y={y + 2} width="3" height="3" rx="1" />
				{/each}
			</svg>
			<figcaption><b>On a computer?</b>Point your phone’s camera here, and this page opens on it.</figcaption>
		</figure>
	{/if}

	{#await data.release then release}
		{#if release?.sha256 && device !== 'apple'}
			<details>
				<summary>Check that the file is the real one<ChevronDown size={15} /></summary>
				<p>Android checks the signature with every update. To check the first download yourself, compare its SHA-256:</p>
				<code>{release.sha256}</code>
			</details>
		{/if}
	{/await}
</div>
<div class="tossed" bind:this={icon} aria-hidden="true"><Eye open={1} size={28} /></div>

<style>
	.page {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.25rem;
		max-width: calc(34rem + 2 * var(--pad));
		padding-block: 0 1.5rem;
	}
	/* On a phone the one on the page is seen down to its middle, and goes on under the words. */
	.stage {
		position: relative;
		display: grid;
		justify-content: center;
		height: 18.5rem;
		margin-inline: calc(-1 * var(--pad));
		padding-top: 0.75rem;
		overflow: hidden;
		mask-image: linear-gradient(#000 74%, transparent);
	}
	/* The light it stands in. */
	.stage::before {
		content: '';
		position: absolute;
		inset: 0 -10% -30%;
		background:
			radial-gradient(32% 44% at 34% 46%, color-mix(in srgb, var(--lilac) 34%, transparent), transparent),
			radial-gradient(32% 40% at 68% 38%, color-mix(in srgb, var(--apricot) 28%, transparent), transparent);
		animation: dim 7s ease-in-out infinite;
	}
	.words {
		display: grid;
		position: relative;
	}
	.words > * {
		grid-area: 1 / 1;
	}
	h1 {
		font-size: clamp(2.125rem, 1.5rem + 2.6vw, 3.5rem);
		font-weight: 370;
		line-height: 1.02;
		letter-spacing: -0.032em;
		text-wrap: balance;
	}
	.lead {
		margin-top: 0.75rem;
		font: 400 1.125rem/1.45 var(--text);
		color: var(--muted);
		text-wrap: pretty;
	}
	.note {
		margin-top: 1.25rem;
		padding: 0.875rem 1.125rem;
		border-radius: 1.125rem;
		background: var(--card);
		box-shadow: var(--rim);
		font: 400 0.9375rem/1.5 var(--ui);
	}
	.get {
		margin-top: 1.25rem;
	}
	.get .btn {
		width: 100%;
		min-height: 3.125rem;
		font-size: 1rem;
	}
	.which {
		margin-top: 0.75rem;
		font: 400 0.875rem/1.4 var(--ui);
		text-align: center;
		color: var(--hint);
	}
	section h1 {
		margin-bottom: 0.875rem;
	}
	ol {
		display: grid;
		gap: 0.125rem;
		margin-inline: -0.625rem;
		counter-reset: step;
	}
	li {
		position: relative;
		counter-increment: step;
	}
	li button {
		width: 100%;
		padding: 0.625rem 0.75rem 0.625rem 3.625rem;
		border-radius: 1.125rem;
		font: 400 0.9375rem/1.45 var(--ui);
		text-align: left;
		color: var(--muted);
		text-wrap: pretty;
		transition: background-color 0.4s, scale 0.3s var(--spring);
	}
	li button:active {
		scale: 0.985;
	}
	.now button {
		background: var(--btn);
	}
	li span {
		display: block;
	}
	/* Beside a name alone, the number is level with it. */
	.started li button {
		padding-top: 0.9375rem;
		padding-bottom: 0.875rem;
	}
	li::before {
		content: counter(step);
		position: absolute;
		z-index: 1;
		left: 0.625rem;
		top: 0.625rem;
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		background: var(--btn);
		box-shadow: var(--rim);
		font: 420 1rem/1 var(--title);
		color: var(--ink);
		transition: background-color 0.4s, color 0.4s, scale 0.5s var(--spring);
	}
	:is(.now, .past)::before {
		background: var(--accent);
		color: var(--bg);
	}
	.now::before {
		scale: 1.08;
	}
	/* They follow each other, so a line leads from one to the next, and fills while one is being shown. */
	li:not(:last-child)::after {
		content: '';
		position: absolute;
		left: 1.5625rem;
		top: 3rem;
		bottom: -0.375rem;
		width: 2px;
		border-radius: 2px;
		background: linear-gradient(var(--accent) 0 0) no-repeat var(--feed-rule);
		background-size: 100% 0;
	}
	li.past::after {
		background-size: 100% 100%;
	}
	ol.started:not(.chosen) .now::after {
		animation: lead var(--lasts) linear both;
	}
	@keyframes lead {
		from { background-size: 100% 0; }
		to { background-size: 100% 100%; }
	}
	li b {
		display: block;
		font-weight: 540;
		color: var(--ink);
	}
	/* Out of sight until it is thrown. */
	.tossed {
		position: fixed;
		z-index: 60;
		inset: 0 auto auto 0;
		display: grid;
		visibility: hidden;
		place-items: center;
		width: 3.5rem;
		height: 3.5rem;
		border-radius: 1.0625rem;
		background: radial-gradient(circle at 50% -10%, #4a5ff0, #6a3fb0 34%, #000 72%);
		box-shadow: 0 1rem 2.25rem -0.5rem #6a4bd8, inset 0 0 0 1px rgb(255 255 255 / 0.16);
		color: #fff;
		pointer-events: none;
	}
	figure {
		display: none;
	}
	/* A camera wants dark on light, whatever the theme. */
	figure svg {
		display: block;
		width: 100%;
		border-radius: 1.125rem;
		background: #fff;
		box-shadow: var(--rim);
		fill: none;
		stroke: #000;
		stroke-width: 1;
	}
	.dots {
		stroke-width: 0.86;
		stroke-linecap: round;
	}
	.full {
		fill: #000;
		stroke: none;
	}
	figcaption {
		font: 400 0.9375rem/1.45 var(--ui);
		color: var(--hint);
		text-wrap: pretty;
	}
	figcaption b {
		display: block;
		font-weight: 540;
		color: var(--ink);
	}
	details {
		font: 400 0.875rem/1.5 var(--ui);
		color: var(--hint);
	}
	summary {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2.75rem;
		list-style: none;
		cursor: pointer;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary :global(svg) {
		transition: rotate 0.3s var(--ease);
	}
	[open] summary :global(svg) {
		rotate: 180deg;
	}
	code {
		display: block;
		margin-top: 0.5rem;
		overflow-wrap: anywhere;
		font-size: 0.8125rem;
		color: var(--muted);
		user-select: all;
	}
	/* Here the whole phone fits, beside everything there is to say about it. */
	@media (min-width: 900px) {
		.page {
			grid-template-columns: minmax(0, 1fr) minmax(0, 26rem);
			grid-template-rows: repeat(4, auto) 1fr;
			gap: 1.75rem clamp(3rem, 7vw, 6rem);
			max-width: 76rem;
			padding-block: 3rem 2rem;
		}
		.page > * {
			grid-column: 1;
		}
		.page > .stage {
			grid-area: 1 / 2 / -1 / 2;
			position: sticky;
			top: calc(var(--header-h) + 1.5rem);
			align-self: start;
			height: auto;
			margin: 0;
			padding-block: 1rem 3rem;
			mask-image: none;
			overflow: visible;
		}
		.stage :global(.phone) {
			--w: 17rem;
		}
		.stage::before {
			inset: -12% -20%;
		}
		.get {
			display: flex;
			align-items: center;
			gap: 1.25rem;
			margin-top: 1.75rem;
		}
		.get .btn {
			width: auto;
			padding-inline: 1.75rem;
		}
		.which {
			text-align: left;
		}
		.get .which {
			margin: 0;
		}
		figure {
			display: grid;
			grid-template-columns: 8rem minmax(0, 16rem);
			gap: 1.25rem;
			align-items: center;
		}
	}
</style>
