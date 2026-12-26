<script lang="ts">
	/** A year's goal as a row of books to fill, one mark each while there is room for them. */
	let { done, goal }: { done: number; goal: number } = $props();
	const marks = $derived(goal <= 52 ? goal : 1);
</script>

<div class={['line', { met: done >= goal }]} data-hue="sage" role="progressbar" aria-label="Reading goal" aria-valuemin="0" aria-valuemax={goal} aria-valuenow={Math.min(done, goal)} aria-valuetext="{done} of {goal} books">
	{#each { length: marks }, i (i)}
		<i class={{ last: marks > 1 && i === done - 1 }} style:--fill={marks > 1 ? Number(i < done) : Math.min(1, done / goal)} style:--i={i / marks}></i>
	{/each}
</div>

<style>
	.line {
		display: flex;
		gap: 2px;
		height: 0.5rem;
	}
	i {
		flex: 1;
		position: relative;
		border-radius: 2px;
		background: var(--raised);
	}
	i:first-child {
		border-radius: 99px 2px 2px 99px;
	}
	i:last-child {
		border-radius: 2px 99px 99px 2px;
	}
	i:only-child {
		border-radius: 99px;
	}
	i::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: var(--hue);
		transform-origin: left;
		transform: scaleX(var(--fill));
		transition: transform 0.4s var(--ease);
		animation: fill 0.4s var(--ease) backwards;
		animation-delay: calc(var(--i) * 500ms);
	}
	/* The latest one is still wet, and a goal that is met shines from end to end. */
	i.last::after {
		box-shadow: 0 0 10px var(--hue);
	}
	.line {
		border-radius: 99px;
		transition: box-shadow 0.6s;
	}
	.met {
		position: relative;
		box-shadow: 0 0 26px -4px color-mix(in srgb, var(--hue) 70%, transparent);
	}
	@media (prefers-reduced-motion: no-preference) {
		.met::after {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: inherit;
			background: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.75), transparent 70%) 0 0 / 45% 100% no-repeat;
			mix-blend-mode: soft-light;
			animation: shine 4.5s 1.2s ease-in-out infinite;
		}
	}
	@keyframes shine {
		from { background-position: -90% 0; }
		45%, to { background-position: 190% 0; }
	}
	@keyframes fill {
		from {
			transform: scaleX(0);
		}
	}
</style>
