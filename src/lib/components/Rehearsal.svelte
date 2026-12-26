<script lang="ts" module>
	/** What the phone is showing: the app itself, or one of the three things to do to get it. */
	export type Act = 'app' | 'fetch' | 'open' | 'install';
</script>

<script lang="ts">
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Check from '@lucide/svelte/icons/check';
	import Heart from '@lucide/svelte/icons/heart';
	import LibraryBig from '@lucide/svelte/icons/library-big';
	import Newspaper from '@lucide/svelte/icons/newspaper';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import { onMount } from 'svelte';
	import { swap } from '$lib/motion';
	import Cover from './Cover.svelte';
	import Eye from './Eye.svelte';
	import Marble from './Marble.svelte';
	import Stars from './Stars.svelte';

	/**
	 * A small phone that does what the reader is about to do on theirs, so that nothing Android asks
	 * comes as a surprise. Every scene is a few CSS animations one after the other; changing `act` plays
	 * the next from its start. It is a picture: everything it says is written beside it as well.
	 */
	let { act }: { act: Act } = $props();

	let now = $state('');
	onMount(() => void (now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })));
</script>

{#snippet mark(size: number)}<Eye open={1} {size} />{/snippet}

<div class="phone dark" aria-hidden="true">
	<div class="screen">
		{#key act}
			<div class={['scene', act]} in:swap={{ duration: 420, y: 0 }} out:swap={{ duration: 260, y: 0 }}>
				<div class="home">
					<time>{now}</time>
					<div class="icons">
						{#each { length: 7 }, i (i)}<i></i>{/each}
						<b class="slot">{#if act === 'install'}<span>{@render mark(28)}</span>{/if}</b>
					</div>
				</div>

				{#if act === 'fetch'}
					<div class="notice">
						<b class="icon">{@render mark(20)}</b>
						<div><strong>tractatus.apk</strong><span class="first">Downloading</span><span class="then">Tap to open</span><u></u></div>
						<em><Check size={12} strokeWidth={3} /></em>
						<s class="tap"></s>
					</div>
				{:else if act === 'open'}
					<div class="scrim"></div>
					<div class="ask">
						<b class="icon">{@render mark(24)}</b>
						<strong>Tractatus</strong>
						<p>Do you want to install this app?</p>
						<div><span>Cancel</span><span class="yes">Install<s class="tap"></s></span></div>
						<u></u>
					</div>
				{/if}
				{#if act === 'install'}<s class="tap on-icon"></s>{/if}

				{#if act === 'app' || act === 'install'}
					<div class="app">
						<i class="light"></i>
						<header>{@render mark(17)}<strong>Tractatus</strong><b class="me"><Marble seed="ada" across={8} alive={false} /></b></header>
						<div class="under"><div class="feed">
							<article>
								<div class="art"><Marble seed="on the limits of language" ratio={1.9} across={14} alive={false} /></div>
								<h4>On the limits of language</h4>
								<i style:width="94%"></i><i style:width="70%"></i>
							</article>
							<article class="book">
								<span><Cover src={null} title="Middlemarch" author="George Eliot" eager /></span>
								<div><h4>Middlemarch</h4><p><Stars value={5} size={9} /><Heart size={9} fill="var(--heart)" color="var(--heart)" /></p><i style:width="96%"></i><i style:width="62%"></i></div>
							</article>
							<article>
								<h4>Notes from a slow winter</h4>
								<i style:width="88%"></i><i style:width="96%"></i><i style:width="54%"></i>
							</article>
							<article class="book">
								<span><Cover src={null} title="Walden" author="Henry David Thoreau" eager /></span>
								<div><h4>Walden</h4><p><Stars value={4} size={9} /></p><i style:width="80%"></i><i style:width="92%"></i></div>
							</article>
						</div></div>
						<nav><Newspaper size={13} /><BookOpen size={13} /><b><Plus size={13} /></b><Search size={13} /><LibraryBig size={13} /></nav>
						<div class="wake"><span>{@render mark(72)}</span></div>
					</div>
				{/if}
			</div>
		{/key}
	</div>
</div>

<style>
	.phone {
		--w: 13.5rem;
		position: relative;
		width: var(--w);
		aspect-ratio: 9 / 19;
		padding: 0.375rem;
		border-radius: 2.125rem;
		background: linear-gradient(150deg, #3c3c44, #17171b 32%, #0c0c0e 70%, #33333a);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.12), 0 2.5rem 4rem -1.5rem rgb(0 0 0 / 0.6);
		color: var(--ink);
		user-select: none;
	}
	.screen {
		position: relative;
		height: 100%;
		overflow: hidden;
		border-radius: 1.8125rem;
		background: #000;
		/* So that its rounded corners also cut what moves inside. */
		isolation: isolate;
	}
	.scene,
	.app,
	.home,
	.scrim {
		position: absolute;
		inset: 0;
	}
	strong,
	h4 {
		font: 540 0.75rem/1.25 var(--ui);
	}

	/* ── The phone's own screen ── */
	.home {
		background:
			radial-gradient(90% 45% at 78% 0, #35409c, transparent),
			radial-gradient(80% 40% at 10% 100%, #7a3f6c, transparent),
			#0b0b12;
	}
	time {
		display: block;
		padding-top: 2.5rem;
		font: 300 2.5rem/1 var(--ui);
		letter-spacing: -0.04em;
		text-align: center;
	}
	.icons {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 1rem 0.875rem;
		padding: 2.25rem 1.125rem;
	}
	.icons > * {
		aspect-ratio: 1;
		border-radius: 0.75rem;
	}
	.icons i {
		background: rgb(255 255 255 / 0.1);
	}
	.icon,
	.slot span {
		display: grid;
		flex: none;
		place-items: center;
		background: radial-gradient(circle at 50% -10%, #4a5ff0, #6a3fb0 34%, #000 72%);
		color: #fff;
	}
	.slot span {
		width: 100%;
		height: 100%;
		border-radius: inherit;
		box-shadow: 0 0 0 1px rgb(255 255 255 / 0.12), 0 0 1.75rem -0.25rem #6a5af0;
		animation: drop 0.75s 0.35s var(--spring) backwards;
	}
	@keyframes drop {
		from { opacity: 0; scale: 1.9; translate: 0 -1.5rem; }
	}

	/* ── A finger ── */
	.tap {
		position: absolute;
		inset: calc(50% - 1rem) auto auto calc(50% - 1rem);
		z-index: 3;
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		background: rgb(255 255 255 / 0.55);
		animation: tap 0.7s var(--at) ease-out both;
	}
	@keyframes tap {
		from { opacity: 0; scale: 1.7; }
		35% { opacity: 0.8; scale: 0.8; }
		to { opacity: 0; scale: 1.5; }
	}

	/* ── One: it comes ── */
	.notice {
		--at: 3.9s;
		position: absolute;
		inset: 1.75rem 0.5rem auto;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.625rem;
		border-radius: 1.125rem;
		background: #26262c;
		box-shadow: 0 1rem 2rem -0.5rem rgb(0 0 0 / 0.7), inset 0 0 0 1px rgb(255 255 255 / 0.08);
		animation: fall 0.7s 0.35s var(--spring) backwards, press 0.4s 4s ease-out;
	}
	@keyframes fall {
		from { translate: 0 -170%; }
	}
	@keyframes press {
		50% { scale: 0.96; }
	}
	.notice .icon {
		width: 2rem;
		height: 2rem;
		border-radius: 0.625rem;
	}
	.notice div {
		position: relative;
		flex: 1;
		min-width: 0;
		height: 2rem;
	}
	.notice strong,
	.notice span {
		display: block;
	}
	.notice span {
		position: absolute;
		font: 400 0.6875rem/1.3 var(--ui);
		color: var(--hint);
	}
	.first { animation: fade-out 0.25s 3.1s both; }
	.then { animation: rise-in 0.4s 3.3s var(--ease) both; }
	u {
		position: absolute;
		inset: auto 0 -0.1875rem;
		height: 3px;
		border-radius: 2px;
		background: linear-gradient(90deg, #7f9cff, #f4a27e);
		transform-origin: 0;
	}
	.notice u {
		animation: along 2s 1s cubic-bezier(0.5, 0, 0.3, 1) both, fade-out 0.25s 3.1s forwards;
	}
	@keyframes along {
		from { scale: 0 1; }
	}
	em {
		display: grid;
		place-items: center;
		width: 1.25rem;
		height: 1.25rem;
		border-radius: 50%;
		background: var(--ok);
		color: #000;
		animation: pop 0.5s 3.1s var(--spring) backwards;
	}
	@keyframes pop {
		from { opacity: 0; scale: 0.2; }
	}

	/* ── Two: it asks ── */
	.scrim {
		background: rgb(0 0 0 / 0.55);
		animation: fade-in 0.4s 0.3s backwards;
	}
	.ask {
		--at: 2s;
		position: absolute;
		inset: 5.25rem 0.75rem auto;
		display: grid;
		justify-items: center;
		padding: 1.125rem 0.75rem 0.875rem;
		overflow: hidden;
		border-radius: 1.375rem;
		background: #26262c;
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08), 0 1.5rem 3rem -1rem #000;
		text-align: center;
		animation: ask 0.6s 0.4s var(--ease) backwards;
	}
	@keyframes ask {
		from { opacity: 0; translate: 0 2rem; scale: 0.94; }
	}
	.ask .icon {
		width: 2.5rem;
		height: 2.5rem;
		margin-bottom: 0.5rem;
		border-radius: 0.8125rem;
	}
	.ask p {
		margin: 0.125rem 0 0.875rem;
		font: 400 0.6875rem/1.4 var(--ui);
		color: var(--hint);
	}
	.ask div {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.375rem;
		width: 100%;
	}
	.ask span {
		position: relative;
		padding: 0.4375rem;
		border-radius: 99px;
		font: 540 0.6875rem/1.2 var(--ui);
		color: var(--muted);
	}
	.ask .yes {
		background: var(--accent);
		color: #000;
		animation: press 0.4s 2.1s ease-out;
	}
	.ask .tap {
		background: rgb(90 110 240 / 0.7);
	}
	.ask u {
		bottom: 0;
		animation: along 1.8s 2.6s cubic-bezier(0.5, 0, 0.3, 1) both;
	}

	/* ── Three: it opens ── */
	.on-icon {
		--at: 1.5s;
		/* The last of the second row. */
		inset: calc(2.5rem + 2.5rem + 2.25rem + 4.0625rem) calc(1.125rem + 0.3125rem) auto auto;
	}
	.app {
		--at: 0s;
		overflow: hidden;
		border-radius: inherit;
		background: #000;
	}
	.install .app {
		--at: 1.95s;
		transform-origin: 84% 34%;
		animation: launch 0.5s var(--at) var(--ease) backwards;
	}
	@keyframes launch {
		from { opacity: 0; scale: 0.16; border-radius: 4rem; }
		30% { opacity: 1; }
	}
	/* The eye opens on black, and is then in its place in the name. */
	.wake {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		background: #000;
		animation: fade-out 0.5s calc(var(--at) + 1.5s) both;
	}
	.wake span {
		animation: home 0.7s calc(var(--at) + 1.4s) cubic-bezier(0.6, 0, 0.16, 1) both;
	}
	@keyframes home {
		to { translate: -4.25rem -10.75rem; scale: 0.24; }
	}
	.app .light {
		position: absolute;
		inset: -35% -30% auto;
		height: 70%;
		border-radius: 50%;
		background:
			radial-gradient(40% 42% at 66% 46%, #c4552f, transparent),
			radial-gradient(48% 50% at 42% 44%, #7a3f9c, transparent),
			radial-gradient(60% 56% at 40% 40%, #1f3fc0, transparent);
		opacity: 0.8;
		animation: rise 1.4s calc(var(--at) + 1.5s) var(--ease) backwards, sway 8s ease-in-out infinite alternate;
	}
	@keyframes rise {
		from { opacity: 0; translate: 0 -30%; }
	}
	@keyframes sway {
		from { transform: translateX(-6%); }
		to { transform: translateX(6%) scale(1.06); }
	}
	header {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 0.375rem;
		padding: 1.625rem 0.875rem 0.5rem;
	}
	header strong {
		font: 420 0.9375rem/1 var(--title);
		letter-spacing: -0.02em;
	}
	.me {
		width: 1.125rem;
		height: 1.125rem;
		margin-left: auto;
		overflow: hidden;
		border-radius: 50%;
	}
	/* What goes up under the name fades there, as it does in the app. */
	.under {
		position: absolute;
		inset: 0;
		overflow: hidden;
		mask-image: linear-gradient(transparent 1.875rem, #000 3.25rem);
	}
	/* It is read a little, by nobody in particular. */
	.feed {
		padding: 3.5rem 0.875rem 4rem;
		animation: read 13s calc(var(--at) + 4s) ease-in-out infinite alternate backwards;
	}
	@keyframes read {
		0%, 8% { transform: none; }
		48%, 58% { transform: translateY(-7.5rem); }
		100% { transform: translateY(-12rem); }
	}
	article {
		display: grid;
		gap: 0.3125rem;
		padding-bottom: 1rem;
		animation: rise-in 0.7s calc(var(--at) + 1.75s) var(--ease) backwards;
	}
	article:nth-child(2) { animation-delay: calc(var(--at) + 1.87s); }
	article:nth-child(3) { animation-delay: calc(var(--at) + 1.99s); }
	.art {
		height: 5.75rem;
		overflow: hidden;
		border-radius: 0.875rem;
		margin-bottom: 0.1875rem;
	}
	h4 {
		font: 420 0.9375rem/1.15 var(--title);
		letter-spacing: -0.018em;
	}
	article i {
		height: 0.3125rem;
		border-radius: 99px;
		background: var(--raised);
	}
	.book {
		grid-template-columns: 2.875rem 1fr;
		gap: 0.75rem;
	}
	.book > div {
		display: grid;
		align-content: center;
		gap: 0.3125rem;
	}
	.book p {
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}
	nav {
		position: absolute;
		inset: auto 0 0;
		display: flex;
		align-items: center;
		justify-content: space-around;
		padding: 1.25rem 0.5rem 0.875rem;
		background: linear-gradient(transparent, #000 40%);
		color: var(--hint);
	}
	nav > :global(:first-child) {
		color: var(--ink);
	}
	nav b {
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		background: var(--accent);
		color: #000;
	}
	/* Without movement each scene is its last picture. */
	@media (prefers-reduced-motion: reduce) {
		.phone *, .phone {
			animation-delay: 0s !important;
		}
		.tap { display: none; }
	}
</style>
