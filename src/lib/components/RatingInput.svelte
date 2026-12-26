<script lang="ts">
	import Star from '@lucide/svelte/icons/star';
	import StarHalf from '@lucide/svelte/icons/star-half';
	import X from '@lucide/svelte/icons/x';
	import { swap } from '$lib/motion';
	import { buzz, spark } from '$lib/touch';

	let { value = $bindable() }: { value: number | null } = $props();
	let hover = $state<number | null>(null);
	/** Where the finger or the mouse is, in stars. The ones near it lean in. */
	let near = $state<number | null>(null);
	let pressed = $state(false);
	/** What it was when the finger came down. The same star again takes it back. */
	let before: number | null = null;
	let track = $state<HTMLElement>();
	const shown = $derived(hover ?? value ?? 0);

	/** Half a star to five, as one would say it. */
	const WORDS = ['Dreadful', 'Bad', 'Poor', 'Weak', 'So-so', 'Fine', 'Good', 'Very good', 'Superb', 'A favourite'];
	const word = $derived(shown ? WORDS[shown * 2 - 1] : '');

	const lean = (n: number) => (near === null ? 1 : 1 + 0.3 * Math.max(0, 1 - Math.abs(near - (n - 0.5)) / 1.4));

	/** A slider in all but looks: left half of a star is .5, arrows move by .5. */
	function at(event: PointerEvent, el: HTMLElement): number | null {
		const { left, width } = el.getBoundingClientRect();
		if (event.clientX < left - 6) return (near = null);
		near = Math.max(0, Math.min(5, ((event.clientX - left) / width) * 5));
		return Math.max(0.5, Math.min(5, Math.ceil(near * 2) / 2));
	}

	function give(next: number | null) {
		if (next === value) return;
		value = next;
		if (next !== 5) return buzz('tick');
		buzz('done');
		spark(track?.lastElementChild, 'glints');
	}

	function onkeydown(event: KeyboardEvent) {
		const step = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[event.key];
		if (step) give(Math.max(0, Math.min(5, (value ?? 0) + step)) || null);
		else if (event.key === 'Home' || event.key === 'Delete' || event.key === 'Backspace') give(null);
		else if (event.key === 'End') give(5);
		else return;
		event.preventDefault();
	}
	const away = () => ((hover = near = null), (pressed = false));
</script>

<div class="rating">
	<div
		class={['track', { pressed }]}
		bind:this={track}
		role="slider"
		tabindex="0"
		aria-label="Rating"
		aria-valuemin="0"
		aria-valuemax="5"
		aria-valuenow={value ?? 0}
		aria-valuetext={value ? `${value} out of 5` : 'Not rated'}
		style:--warmth={shown / 5}
		{onkeydown}
		onpointerdown={(e) => {
			e.currentTarget.setPointerCapture(e.pointerId);
			pressed = true;
			before = value;
			give(at(e, e.currentTarget));
		}}
		onpointermove={(e) => {
			if (e.pointerType !== 'mouse' && !e.buttons) return;
			const next = at(e, e.currentTarget);
			if (e.buttons) give(next);
			hover = e.pointerType === 'mouse' ? next : null;
		}}
		onpointerup={(e) => {
			if (e.pointerType === 'mouse') return void (pressed = false);
			if (value !== null && value === before && near !== null) give(null);
			away();
		}}
		onpointercancel={away}
		onpointerleave={away}
	>
		{#each [1, 2, 3, 4, 5] as n (n)}
			<span class="star" style:scale={lean(n)}>
				<Star size={28} strokeWidth={1.4} />
				{#if shown >= n}<span class="on" style:--n={n}><Star size={28} strokeWidth={1.4} fill="currentColor" /></span>
				{:else if shown >= n - 0.5}<span class="on"><StarHalf size={28} strokeWidth={1.4} fill="currentColor" /></span>{/if}
			</span>
		{/each}
	</div>
	{#if shown}
		<output>{#key shown}<b in:swap={{ duration: 180, y: 6 }}>{shown}</b>{/key}<small aria-hidden="true">{#key word}<span in:swap={{ duration: 220, y: 4 }}>{word}</span>{/key}</small></output>
		{#if value}<button type="button" class="iconbtn clear" aria-label="Clear rating" onclick={() => give(null)}><X size={14} /></button>{/if}
	{/if}
</div>

<style>
	.rating {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		min-height: 2.625rem;
	}
	.track {
		display: flex;
		cursor: pointer;
		touch-action: none;
		border-radius: 0.75rem;
	}
	.star {
		position: relative;
		padding: 4px 3px;
		transform-origin: 50% 70%;
		color: var(--feed-rule);
		transition: scale 0.3s var(--spring);
	}
	.pressed .star {
		transition-duration: 0.12s;
		transition-timing-function: ease-out;
	}
	/* The more it is given, the more they glow. */
	.on {
		position: absolute;
		inset: 4px 3px;
		color: var(--star);
		filter: drop-shadow(0 0 calc(2px + var(--warmth) * 7px) color-mix(in srgb, var(--shine) calc(12% + var(--warmth) * 58%), transparent));
		transition: filter 0.4s;
		animation: fill 0.35s var(--spring) backwards;
		animation-delay: calc((var(--n, 1) - 1) * 22ms);
	}
	@keyframes fill {
		from { scale: 0.4; opacity: 0; }
	}
	output {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		color: var(--ink);
	}
	b {
		min-width: 1.75rem;
		font: 430 1.375rem/1 var(--title);
		font-variant-numeric: lining-nums;
	}
	small {
		font-size: 0.8125rem;
		white-space: nowrap;
		color: var(--hint);
	}
	small span {
		display: inline-block;
	}
	/* On a phone the stars fill their row, and the same star again takes them away. */
	@media (max-width: 480px) {
		.rating { gap: 0.375rem; min-height: 0; }
		.track { flex: 0 1 11.25rem; margin-left: -0.1875rem; }
		.star { display: grid; place-items: center; flex: 1; height: 2.75rem; padding: 0; }
		.on { inset: 0; display: grid; place-items: center; }
		output { flex-direction: column; gap: 0.1875rem; margin-left: auto; text-align: right; align-items: flex-end; }
		b { min-width: 0; font-size: 1.125rem; }
		small { font-size: 0.6875rem; line-height: 1; }
		.clear { display: none; }
	}
</style>
