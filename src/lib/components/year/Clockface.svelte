<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import { clockAt, reachOf, sliceOf, usualHour } from '$lib/year';

	/** When somebody was here, all round the clock, with midnight at the top. */
	let { y }: { y: Year } = $props();
	const most = $derived(Math.max(1, ...y.days.hours));
	const usual = $derived(usualHour(y));
</script>

<div class="face">
	<svg viewBox="0 0 100 100" aria-hidden="true">
		{#each y.days.hours as n, hour (hour)}
			<path class="empty" d={sliceOf(hour, 42)} style:--i={hour} />
			{#if n}<path class={['some', { usual: hour === usual }]} d={sliceOf(hour, reachOf(n / most))} style:--i={hour} />{/if}
		{/each}
	</svg>
	{#each [0, 6, 12, 18] as hour (hour)}<span class="at{hour}">{clockAt(hour)}</span>{/each}
</div>

<style>
	.face {
		position: absolute;
		inset: 0;
		width: min(100cqw - 1.5rem, 100cqh, 34rem);
		aspect-ratio: 1;
		margin: auto;
	}
	svg {
		display: block;
		width: 100%;
	}
	path {
		transform-origin: 50px 50px;
	}
	.empty {
		fill: #fff;
		opacity: 0.1;
		animation: fade-in 0.4s calc(var(--i) * 18ms) backwards;
	}
	.some {
		fill: var(--butter, #f0e2ac);
		animation: out 0.9s calc(0.45s + var(--i) * 40ms) var(--ease) backwards;
	}
	.usual {
		fill: #fff;
	}
	span {
		position: absolute;
		white-space: nowrap;
		font: 520 0.8125rem/1 var(--ui);
		color: var(--muted);
		translate: -50% -50%;
		animation: fade-in 0.6s 0.3s backwards;
	}
	.at0 { left: 50%; top: 3.4%; }
	.at6 { left: 96.5%; top: 50%; }
	.at12 { left: 50%; top: 96.6%; }
	.at18 { left: 3.5%; top: 50%; }
	@keyframes out {
		from {
			transform: scale(0.38);
			opacity: 0;
		}
	}
</style>
