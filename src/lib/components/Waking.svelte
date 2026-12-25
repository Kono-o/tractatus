<script lang="ts">
	import { prefersReducedMotion, Spring } from 'svelte/motion';
	import { between, IRIS, LASHES, LID, SHUT, STROKE, UNDER } from '$lib/eye';

	/** The eye from the logo, `open` by so much, with more light the wider it is. */
	let { open, busy = false }: { open: number; busy?: boolean } = $props();

	const lids = new Spring(0, { stiffness: 0.06, damping: 0.55 });
	$effect(() => {
		void lids.set(open, { instant: prefersReducedMotion.current });
	});
	const wide = $derived(Math.min(1, Math.max(0, lids.current)));
</script>

<div class={['waking', { busy }]} style:--wide={wide} aria-hidden="true">
	<i></i><i></i><i></i>
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={STROKE * 0.8} stroke-linecap="round" stroke-linejoin="round">
		<g class="eye">
			<path d={between(SHUT, UNDER, wide)} />
			<circle cx="12" cy={12 + (1 - wide) * 1.4} r={IRIS * (0.35 + 0.65 * wide)} opacity={Math.max(0, wide * 2 - 0.6)} />
			<path d={LASHES.join('')} opacity={Math.max(0, 1 - wide * 4)} />
			<path d={between(SHUT, LID, wide)} />
		</g>
	</svg>
</div>

<style>
	.waking {
		position: relative;
		isolation: isolate;
		display: grid;
		place-items: center;
		height: 11rem;
		overflow: hidden;
		border-radius: 1.25rem;
		background: #000;
		color: #fff;
	}
	svg {
		width: 6.5rem;
		height: 6.5rem;
		overflow: visible;
	}
	/* The app's own light, coming in from the top as far as the eye is open. */
	i {
		position: absolute;
		z-index: -1;
		inset: -70% -15% auto;
		height: 150%;
		border-radius: 50%;
		filter: blur(26px);
		opacity: calc(0.35 + 0.65 * var(--wide));
		translate: 0 calc((1 - var(--wide)) * -46%);
	}
	i:nth-child(1) {
		background: radial-gradient(closest-side, #2450e0 55%, transparent);
	}
	i:nth-child(2) {
		inset-inline: 8% -12%;
		height: 122%;
		background: radial-gradient(closest-side, #a45fd8 50%, transparent);
		animation: sway 9s ease-in-out infinite alternate;
	}
	i:nth-child(3) {
		inset-inline: 26% -4%;
		height: 96%;
		background: radial-gradient(closest-side, #f58a5c 45%, transparent);
		animation: sway 7s -3s ease-in-out infinite alternate-reverse;
	}
	.waking::after {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0;
		background: var(--grain);
		mix-blend-mode: overlay;
		opacity: 0.28;
	}
	.busy .eye {
		animation: breathe 2.4s ease-in-out infinite;
		transform-origin: 12px 12px;
	}
	@keyframes sway {
		from { transform: translateX(-7%); }
		to { transform: translateX(7%); }
	}
	@keyframes breathe {
		50% { transform: scale(0.95); }
	}
</style>
