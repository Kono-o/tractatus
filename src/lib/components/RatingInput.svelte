<script lang="ts">
	import Star from '@lucide/svelte/icons/star';
	import StarHalf from '@lucide/svelte/icons/star-half';
	import X from '@lucide/svelte/icons/x';
	import { swap } from '$lib/motion';

	let { value = $bindable() }: { value: number | null } = $props();
	let hover = $state<number | null>(null);
	const shown = $derived(hover ?? value ?? 0);

	/** A slider in all but looks: left half of a star is .5, arrows move by .5. */
	function at(event: PointerEvent, el: HTMLElement): number {
		const { left, width } = el.getBoundingClientRect();
		const raw = ((event.clientX - left) / width) * 5;
		return Math.max(0.5, Math.min(5, Math.ceil(raw * 2) / 2));
	}

	function onkeydown(event: KeyboardEvent) {
		const step = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[event.key];
		if (step) value = Math.max(0, Math.min(5, (value ?? 0) + step)) || null;
		else if (event.key === 'Home' || event.key === 'Delete' || event.key === 'Backspace') value = null;
		else if (event.key === 'End') value = 5;
		else return;
		event.preventDefault();
	}
</script>

<div class="rating">
	<div
		class="track"
		role="slider"
		tabindex="0"
		aria-label="Rating"
		aria-valuemin="0"
		aria-valuemax="5"
		aria-valuenow={value ?? 0}
		aria-valuetext={value ? `${value} out of 5` : 'Not rated'}
		{onkeydown}
		onpointerdown={(e) => {
			e.currentTarget.setPointerCapture(e.pointerId);
			value = at(e, e.currentTarget);
		}}
		onpointermove={(e) => {
			const next = at(e, e.currentTarget);
			if (e.buttons) value = next;
			hover = e.pointerType === 'mouse' ? next : null;
		}}
		onpointerleave={() => (hover = null)}
	>
		{#each [1, 2, 3, 4, 5] as n (n)}
			<span class="star">
				<Star size={28} strokeWidth={1.4} />
				{#if shown >= n}<span class="on" style:--n={n}><Star size={28} strokeWidth={1.4} fill="currentColor" /></span>
				{:else if shown >= n - 0.5}<span class="on"><StarHalf size={28} strokeWidth={1.4} fill="currentColor" /></span>{/if}
			</span>
		{/each}
	</div>
	{#if value}
		{#key value}<output in:swap={{ duration: 180, y: 6 }}>{value}</output>{/key}
		<button type="button" class="iconbtn" aria-label="Clear rating" onclick={() => (value = null)}><X size={14} /></button>
	{/if}
</div>

<style>
	.rating {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.625rem;
	}
	.track {
		display: flex;
		cursor: pointer;
		touch-action: none;
		border-radius: 0.75rem;
	}
	.star {
		transition: scale 0.25s var(--spring);
		position: relative;
		padding: 4px 3px;
		color: var(--feed-rule);
	}
	.on {
		position: absolute;
		inset: 4px 3px;
		color: var(--star);
		animation: fill 0.3s var(--spring) backwards;
		animation-delay: calc((var(--n, 1) - 1) * 22ms);
	}
	@keyframes fill {
		from { scale: 0.4; opacity: 0; }
	}
	.star:hover {
		scale: 1.12;
	}
	output {
		min-width: 1.75rem;
		font: 430 1.25rem var(--title);
		font-variant-numeric: lining-nums;
		color: var(--ink);
	}
	@media (max-width: 480px) {
		.rating { grid-column: 1 / -1; gap: 0.25rem; }
		.track { width: min(15rem, 70%); }
		.star { display: grid; place-items: center; width: 20%; height: 2.75rem; padding: 0; }
		.on { inset: 0; display: grid; place-items: center; }
		output { margin-left: auto; }
	}
</style>
