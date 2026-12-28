<script lang="ts">
	import type { AuthorRef } from '$lib/api/schema';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import type { Thinker } from '$lib/year';
	import Eye from '../Eye.svelte';
	import Marble from '../Marble.svelte';
	import Emblem from './Emblem.svelte';

	/** Whom their reading is like. It lies on its face at first. */
	let { thinker, reader }: { thinker: Thinker; reader: AuthorRef } = $props();
</script>

<div class="table">
	<div class="card">
		<div class="back" aria-hidden="true"><Marble seed={reader.avatarSeed || reader.userId} dye={dyeOf(reader.avatarUrl)} /><span><Eye open={0} size={84} stroke={1.2} /></span></div>
		<div class="face">
			<div class="drawing"><Emblem of={thinker.id} delay={1500} /></div>
			<h2>{thinker.name}</h2>
			<p>{thinker.kind}</p>
		</div>
	</div>
</div>

<style>
	.table {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		perspective: 1400px;
	}
	.card {
		--w: min(78cqw, 70cqh, 24rem);
		display: grid;
		width: var(--w);
		aspect-ratio: 5 / 7;
		transform-style: preserve-3d;
		animation: turn-over 1.3s 0.5s cubic-bezier(0.5, 0, 0.15, 1) backwards;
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
		background: #f7f5f0;
		color: #17150f;
		text-align: center;
	}
	.drawing {
		align-self: center;
		width: 68%;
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
