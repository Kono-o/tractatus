<script lang="ts">
	import type { AuthorRef } from '$lib/api/schema';
	import type { Dye } from '$lib/dye';
	import type { Thinker } from '$lib/year';
	import Eye from '../Eye.svelte';
	import Marble from '../Marble.svelte';
	import Emblem from './Emblem.svelte';

	/** Whom their reading is like. It lies on its face at first, and stays so while nobody can tell. */
	let { thinker, reader, dye }: { thinker: Thinker | null; reader: AuthorRef; dye: Dye | null | undefined } = $props();

	/** It follows a pointer a little. */
	let lean = $state.raw({ x: 0, y: 0 });
	const tilt = (event: PointerEvent) => event.pointerType === 'mouse' && (lean = { x: event.clientX / innerWidth - 0.5, y: event.clientY / innerHeight - 0.5 });
</script>

<svelte:window onpointermove={tilt} />

<div class="table"><div class="held" style:transform="rotateY({(lean.x * 16).toFixed(1)}deg) rotateX({(lean.y * -12).toFixed(1)}deg)">
	<div class={['card', { shut: !thinker }]}>
		<div class="back" aria-hidden="true"><Marble seed={reader.avatarSeed || reader.userId} {dye} /><span><Eye open={0} size={84} stroke={1.2} /></span></div>
		<div class="face"><div class="edge" aria-hidden="true"><Marble seed={reader.avatarSeed || reader.userId} {dye} /></div>
			{#if thinker}
				<div class="drawing"><Emblem of={thinker.id} delay={1500} /></div>
				<h2>{thinker.name}</h2>
				<p>{thinker.kind}</p>
			{/if}
		</div>
	</div>
</div></div>

<style>
	.table {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		perspective: 1400px;
	}
	.held {
		transform-style: preserve-3d;
		transition: transform 0.5s var(--ease);
	}
	.card {
		--w: min(78cqw, 70cqh, 24rem);
		display: grid;
		width: var(--w);
		aspect-ratio: 5 / 7;
		transform-style: preserve-3d;
		animation: turn-over 1.3s 0.5s cubic-bezier(0.5, 0, 0.15, 1) backwards, hang 6s 1.8s ease-in-out infinite alternate;
	}
	.shut {
		transform: rotateY(180deg);
		animation: rise-in 0.8s 0.2s var(--ease) backwards, hang 6s 1s ease-in-out infinite alternate;
	}
	.card > * {
		grid-area: 1 / 1;
		border-radius: calc(var(--w) * 0.06);
		overflow: hidden;
		backface-visibility: hidden;
	}
	.back {
		position: relative;
		transform: rotateY(180deg);
	}
	.back span {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		color: #fff;
	}
	.face {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto auto;
		justify-items: center;
		padding: calc(var(--w) * 0.09);
		background: var(--creases) 0 0 / 30rem, #f7f5f0;
		color: #17150f;
		text-align: center;
	}
	/* The reader's own paper goes round it. */
	.face {
		position: relative;
	}
	.edge {
		position: absolute;
		inset: 0;
		mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
		padding: calc(var(--w) * 0.035);
	}
	.edge :global(.sheet) {
		position: absolute;
		inset: 0;
	}
	.drawing {
		align-self: center;
		width: 80%;
	}
	h2 {
		font: 440 calc(var(--w) * 0.118) / 1 var(--title);
		letter-spacing: -0.03em;
	}
	p {
		margin-top: 0.5rem;
		font: 520 calc(var(--w) * 0.047) / 1.2 var(--ui);
		color: #676258;
	}
	@keyframes hang {
		from {
			rotate: y -4deg;
		}
		to {
			rotate: y 5deg;
		}
	}
	@keyframes turn-over {
		from {
			transform: translateY(18cqh) rotateY(180deg);
			opacity: 0;
		}
		30% {
			transform: translateY(0) rotateY(180deg);
			opacity: 1;
		}
	}
</style>
