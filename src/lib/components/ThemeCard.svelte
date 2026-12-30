<script lang="ts">
	import { isStill } from '$lib/paint';
	import { glow, type Ramp } from '$lib/ramps';

	/** A theme as it would be chosen: a small piece of a page, with its light moving on it. */
	let { name, ramp, on, n = 0, onclick }: { name: string; ramp: Ramp; on: boolean; /** Which it is, so that they do not all move as one. */ n?: number; onclick: () => void } = $props();
</script>

<button type="button" class={{ on }} role="radio" aria-checked={on} aria-label={name} title={name} {onclick}>
	<span class={{ held: isStill() }}>
		<b style:background={glow(ramp)} style:animation-delay="{n * -1.7}s"></b>
	</span>
</button>

<style>
	button {
		aspect-ratio: 1;
		width: 100%;
		border-radius: 50%;
		transition: scale 0.3s var(--spring), box-shadow 0.25s;
	}
	button:active {
		scale: 0.92;
	}
	.on {
		box-shadow: 0 0 0 2px var(--card), 0 0 0 3.5px var(--ink);
	}
	span {
		position: relative;
		display: block;
		height: 100%;
		border-radius: inherit;
		overflow: hidden;
		background: var(--bg);
	}
	/* Or black on black would have no edge. */
	span::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ink) 16%, transparent);
	}
	/* Only moved, which costs a phone nothing. */
	b {
		position: absolute;
		inset: -12% -45%;
		animation: drift 6s ease-in-out infinite alternate;
	}
	.held b {
		animation-play-state: paused;
	}
	@keyframes drift {
		from {
			transform: translateX(-20%) rotate(-9deg) scaleY(0.92);
		}
		to {
			transform: translateX(16%) rotate(11deg) scaleY(1.3);
		}
	}
</style>
