<script lang="ts">
	/** A year's goal as a row of books to fill, one mark each while there is room for them. */
	let { done, goal }: { done: number; goal: number } = $props();
	const marks = $derived(goal <= 52 ? goal : 1);
</script>

<div class="line" data-hue="sage" role="progressbar" aria-label="Reading goal" aria-valuemin="0" aria-valuemax={goal} aria-valuenow={Math.min(done, goal)} aria-valuetext="{done} of {goal} books">
	{#each { length: marks }, i (i)}
		<i style:--fill={marks > 1 ? Number(i < done) : Math.min(1, done / goal)} style:--i={i / marks}></i>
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
		overflow: hidden;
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
	@keyframes fill {
		from {
			transform: scaleX(0);
		}
	}
</style>
