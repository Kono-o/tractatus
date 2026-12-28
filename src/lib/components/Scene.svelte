<script lang="ts">
	import Heart from '@lucide/svelte/icons/heart';
	import { DAWN, DUSK, type Look } from '$lib/icons';
	import { quiet } from '$lib/marble';
	import AppIcon from './AppIcon.svelte';
	import Avatar from './Avatar.svelte';
	import Cover from './Cover.svelte';
	import Eye from './Eye.svelte';
	import Marble from './Marble.svelte';
	import Stars from './Stars.svelte';

	/** A small picture of what one can do here, made of the things themselves. It comes together when it is `on`. */
	let { of, on, hollow = false }: {
		of: 'books' | 'essay' | 'readers' | 'app';
		on: boolean;
		/** Without the eye in the middle, where there is one already. */
		hollow?: boolean;
	} = $props();

	const READERS = ['ada', 'bertrand', 'gottlob', 'emily', 'jorge', 'mary'];
	const HOMES: Look[] = [
		DUSK,
		{ ...DUSK, open: true, style: 'marble', colour: 'green' },
		DAWN,
		{ ...DUSK, ink: 'gold', style: 'cloth', colour: 'red', ornament: 'ring' },
		{ ...DUSK, open: true, style: 'plain', colour: 'violet', ornament: 'rays' }
	];
</script>

<div class={['scene', { on }]} aria-hidden="true">
	{#if of === 'books'}
		<div class="fan">
			<span><Cover src={null} title="The Ego and Its Own" author="Max Stirner" eager /></span>
			<span><Cover src={null} title="The Foundations of Arithmetic" author="Gottlob Frege" eager /></span>
			<span><Cover src={null} title="Beyond Good and Evil" author="Friedrich Nietzsche" eager /></span>
		</div>
		<div class="stars">{#each { length: 5 }, n (n)}<i style:--n={n}><Stars value={1} quiet size={26} /></i>{/each}<i class="love" style:--n={6}><Heart size={26} fill="var(--heart)" color="var(--heart)" /></i></div>
	{:else if of === 'essay'}
		<div class="sheet">
			<div class="art"><Marble seed="on the limits of language" dye={quiet('on the limits of language')} /></div>
			<b>On the limits<br />of language</b>
			{#each [96, 88, 97, 64] as width, n (n)}<i style:--n={n} style:--wide="{width}%"></i>{/each}
		</div>
	{:else if of === 'readers'}
		<div class="ring">
			{#each READERS as seed, n (seed)}<span style:--n={n}><b><Avatar of={{ avatarSeed: seed, avatarUrl: null }} size={n % 2 ? 52 : 64} eager /></b></span>{/each}
			{#if !hollow}<em><Eye open={on ? 1 : 0} from={0} size={84} /></em>{/if}
		</div>
	{:else}
		<div class="icons">{#each HOMES as icon, n (n)}<span style:--n={n}><AppIcon {icon} size={n ? '4.25rem' : '6.5rem'} /></span>{/each}</div>
	{/if}
</div>

<style>
	.scene {
		/* On paper a shadow as deep as at night would be dirt. */
		--cast: rgb(0 0 0 / 0.16);
		position: relative;
		display: grid;
		place-content: center;
		justify-items: center;
		min-height: 0;
	}

	:global(.dark) .scene {
		--cast: rgb(0 0 0 / 0.45);
	}

	/* ── Books ── */
	.fan {
		display: grid;
		perspective: 900px;
	}
	.fan span {
		grid-area: 1 / 1;
		width: clamp(6rem, min(21vh, 35vw), 9.5rem);
		filter: drop-shadow(0 1.25rem 1.5rem var(--cast));
		transform-origin: 50% 110%;
		transform: translateY(1.5rem) scale(0.86);
		transition: transform 0.9s var(--spring);
	}
	.on .fan :nth-child(1) { transform: rotate(-15deg) translateX(-46%) rotateY(14deg); }
	.on .fan :nth-child(2) { transform: rotate(15deg) translateX(46%) rotateY(-14deg); transition-delay: 0.06s; }
	.on .fan :nth-child(3) { transform: translateY(-0.5rem) scale(1.08); transition-delay: 0.12s; }
	.stars {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		margin-top: 2.5rem;
	}
	.stars i {
		opacity: 0;
		scale: 0;
		transition: opacity 0.2s, scale 0.2s;
	}
	.on .stars i {
		opacity: 1;
		scale: 1;
		transition: opacity 0.2s, scale 0.6s var(--spring);
		transition-delay: calc(0.55s + var(--n) * 0.12s);
	}
	.love {
		margin-left: 0.5rem;
		filter: drop-shadow(0 0 10px color-mix(in srgb, var(--heart) 60%, transparent));
	}

	/* ── An essay, being written ── */
	.sheet {
		display: grid;
		gap: 0.625rem;
		width: clamp(12rem, 36vh, 16rem);
		padding: 0.75rem 0.75rem 1.5rem;
		border-radius: 1.375rem;
		background: var(--card);
		box-shadow: var(--shadow);
		text-align: left;
		rotate: 5deg;
		translate: 0 1.5rem;
		transition: rotate 0.9s var(--spring), translate 0.9s var(--spring);
	}
	.on .sheet {
		rotate: -2.5deg;
		translate: 0 0;
	}
	.art {
		height: clamp(4.5rem, 14vh, 6.5rem);
		overflow: hidden;
		border-radius: 0.875rem;
	}
	.on .art {
		animation: poured 1.1s 0.15s var(--ease) backwards;
	}
	@keyframes poured {
		from { clip-path: circle(0 at 30% 110%); }
		to { clip-path: circle(130% at 30% 110%); }
	}
	.sheet b {
		padding-inline: 0.375rem;
		font: 400 1.5rem/1.08 var(--title);
		letter-spacing: -0.024em;
	}
	.sheet i {
		width: var(--wide);
		height: 0.4375rem;
		margin-inline: 0.375rem;
		border-radius: 99px;
		background: var(--raised);
		transform: scaleX(0);
		transform-origin: 0;
	}
	.on .sheet i {
		transform: none;
		transition: transform 0.7s calc(0.6s + var(--n) * 0.45s) cubic-bezier(0.4, 0, 0.4, 1);
	}

	/* ── Readers, round an eye ── */
	.ring {
		--far: clamp(5.75rem, 18vh, 8.5rem);
		position: relative;
		display: grid;
		place-items: center;
		width: calc(var(--far) * 2);
		height: calc(var(--far) * 2);
		animation: spin 60s linear infinite;
	}
	.ring > * {
		grid-area: 1 / 1;
	}
	.ring span {
		transform: rotate(calc(var(--n) * 60deg)) translateY(0) scale(0.2);
		opacity: 0;
		transition: transform 0.3s, opacity 0.3s;
	}
	.on .ring span {
		transform: rotate(calc(var(--n) * 60deg)) translateY(calc(var(--far) * -1));
		opacity: 1;
		transition: transform 0.9s calc(0.1s + var(--n) * 0.06s) var(--spring), opacity 0.3s calc(0.1s + var(--n) * 0.06s);
	}
	/* Whatever way the ring has turned, everyone stays upright enough. */
	.ring b {
		display: block;
		border-radius: 50%;
		/* All round, since it turns with them. */
		box-shadow: 0 0 1.25rem var(--cast);
	}
	.ring em {
		animation: spin 60s linear infinite reverse;
	}

	/* ── The app, in some of its colours ── */
	.icons {
		display: grid;
		place-items: center;
		width: min(20rem, 100%);
		height: 15rem;
	}
	.icons span {
		grid-area: 1 / 1;
		scale: 0.5;
		opacity: 0;
		filter: drop-shadow(0 1rem 1.25rem var(--cast));
		transition: transform 0.9s calc(var(--n) * 0.06s) var(--spring), scale 0.9s calc(var(--n) * 0.06s) var(--spring), opacity 0.3s calc(var(--n) * 0.06s);
	}
	.on .icons span {
		scale: 1;
		opacity: 1;
	}
	.icons :nth-child(1) { z-index: 1; }
	.on .icons :nth-child(2) { transform: translate(-6.75rem, -3.25rem) rotate(-11deg); }
	.on .icons :nth-child(3) { transform: translate(6.5rem, -3.75rem) rotate(9deg); }
	.on .icons :nth-child(4) { transform: translate(-6rem, 3.75rem) rotate(8deg); }
	.on .icons :nth-child(5) { transform: translate(6.75rem, 3.25rem) rotate(-10deg); }
</style>
