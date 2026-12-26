<script lang="ts">
	import Download from '@lucide/svelte/icons/download';
	import { onMount } from 'svelte';
	import { bytes } from '$lib/format';
	import { LATEST } from '$lib/maker';
	import { APP_CODE } from '$lib/site';
	import { spark } from '$lib/touch';
	import Meta from '$lib/components/Meta.svelte';
	import Waking from '$lib/components/Waking.svelte';
	import type { Release } from './+page';

	let { data } = $props();

	/** Known only once the page runs. Until then it speaks to everyone. */
	let device = $state<'android' | 'apple' | 'other'>('other');
	/** The download has been started, and what is left to do comes to the front. */
	let started = $state(false);
	onMount(() => {
		const { userAgent, maxTouchPoints } = navigator;
		device = /android/i.test(userAgent) ? 'android' : /iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && maxTouchPoints > 1) ? 'apple' : 'other';
	});
</script>

{#snippet get(release: Release | null)}
	<!-- Without a release at hand this is GitHub's page of it, where the file is at the bottom. -->
	<a
		class="btn btn--primary"
		href={release?.url ?? LATEST}
		target={release ? undefined : '_blank'}
		rel="noopener"
		onclick={(e) => ((started = Boolean(release)), spark(e.currentTarget, 'glints'))}><Download size={18} />{release ? 'Download' : 'Get it on GitHub'}</a
	>
	<p class="which">
		{#if release}Version {release.version}, {bytes(release.size)}. <a class="link" href={LATEST} target="_blank" rel="noopener">What is new</a>{:else}The newest version, for Android 7 and later.{/if}
	</p>
{/snippet}

<Meta title="Tractatus for Android" image="/api/og?of=app" description="Everything here, on your home screen. It opens at once and keeps itself up to date." />

<div class="shell page">
	<div class="eye"><Waking open={1} /></div>
	<header>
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

	{#if device !== 'apple'}
		<div class="how">
			<ol class={{ started }}>
				<li><b>Download it</b>It comes from GitHub, where the app is made. If your browser asks whether to keep the file, keep it.</li>
				<li><b>Open the file</b>Tap it in your notifications or downloads. The first time, Android asks you to allow installs from your browser. Allow it and go back.</li>
				<li><b>Install, and sign in</b>With the name and password you have here. From then on the app fetches its own updates.</li>
			</ol>
			<figure>
				<svg viewBox="-2 -2 33 33" role="img" aria-label="QR code that leads to this page">
					<path class="dots" d={APP_CODE} transform="translate(.5 .5)" />
					{#each [[0, 0], [22, 0], [0, 22]] as [x, y] (`${x} ${y}`)}
						<rect x={x + 0.5} y={y + 0.5} width="6" height="6" rx="1.9" /><rect class="full" x={x + 2} y={y + 2} width="3" height="3" rx="1" />
					{/each}
				</svg>
				<figcaption>On a computer? Point your phone’s camera here.</figcaption>
			</figure>
		</div>
	{/if}

	{#await data.release then release}
		{#if release?.sha256 && device !== 'apple'}
			<details>
				<summary>Check that the file is the real one</summary>
				<p>Android checks the signature with every update. To check the first download yourself, compare its SHA-256:</p>
				<code>{release.sha256}</code>
			</details>
		{/if}
	{/await}
</div>

<style>
	.page {
		display: grid;
		gap: 1.5rem;
		max-width: calc(34rem + 2 * var(--pad));
		padding-block: 1rem 1.5rem;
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
	ol {
		display: grid;
		gap: 1.125rem;
		counter-reset: step;
	}
	/* They follow each other, so a line leads from one to the next. */
	li {
		position: relative;
		padding-left: 3rem;
		counter-increment: step;
		font: 400 0.9375rem/1.5 var(--ui);
		color: var(--muted);
		text-wrap: pretty;
	}
	li::before {
		content: counter(step);
		position: absolute;
		left: 0;
		top: -0.1875rem;
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		background: var(--btn);
		box-shadow: var(--rim);
		font: 420 1rem/1 var(--title);
		color: var(--ink);
		transition: background-color 0.4s, color 0.4s;
	}
	li:not(:last-child)::after {
		content: '';
		position: absolute;
		left: 1rem;
		top: 2.125rem;
		bottom: -0.75rem;
		width: 1px;
		background: var(--feed-rule);
	}
	.started li:first-child::before {
		content: '✓';
		background: var(--accent);
		color: var(--bg);
	}
	b {
		display: block;
		font-weight: 540;
		color: var(--ink);
	}
	figure {
		display: none;
	}
	/* A camera wants dark on light, whatever the theme. */
	svg {
		display: block;
		width: 100%;
		border-radius: 1.375rem;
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
		margin-top: 0.75rem;
		font: 400 0.8125rem/1.4 var(--ui);
		text-align: center;
		color: var(--hint);
		text-wrap: balance;
	}
	details {
		font: 400 0.875rem/1.5 var(--ui);
		color: var(--hint);
	}
	summary {
		min-height: 2.75rem;
		padding-block: 0.6875rem;
		cursor: pointer;
	}
	code {
		display: block;
		margin-top: 0.5rem;
		overflow-wrap: anywhere;
		font-size: 0.8125rem;
		color: var(--muted);
		user-select: all;
	}
	@media (min-width: 900px) {
		.page {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			gap: 3rem clamp(3rem, 6vw, 5rem);
			align-items: center;
			max-width: 66rem;
			padding-block: 3.5rem 2rem;
		}
		.eye {
			order: 1;
		}
		.eye :global(.waking) {
			height: 19rem;
			border-radius: 1.75rem;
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
			margin: 0;
			text-align: left;
		}
		.how {
			grid-column: 1 / -1;
			order: 2;
			display: grid;
			grid-template-columns: minmax(0, 1fr) 13rem;
			gap: clamp(3rem, 8vw, 7rem);
			align-items: center;
		}
		figure {
			display: block;
		}
		details {
			grid-column: 1 / -1;
			order: 3;
		}
	}
</style>
