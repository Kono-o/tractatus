<script lang="ts">
	let { done, goal, small = false }: { done: number; goal: number; small?: boolean } = $props();
	const ratio = $derived(Math.min(1, done / goal));
	const ticks = $derived(Math.min(goal, 60));
</script>

<div class={['dial', { small }]} role="progressbar" aria-label="Reading goal" aria-valuemin="0" aria-valuemax={goal}
	aria-valuenow={Math.min(done, goal)} aria-valuetext="{done} of {goal} books">
	<svg viewBox="-50 -50 100 100" aria-hidden="true" fill="none">
		<circle r="39" stroke="var(--rule)" stroke-width={small ? 9 : 3} />
		<circle class="arc" r="39" stroke="currentColor" stroke-width={small ? 9 : 3}
			transform="rotate(-90)" pathLength="100" stroke-dasharray="100" stroke-dashoffset={100 - ratio * 100} />
		{#if !small}
			{#each Array(ticks) as _, i (i)}
				<path d="M0 -44v-5" stroke={i / ticks < ratio ? 'currentColor' : 'var(--feed-rule)'} stroke-width="2"
					transform="rotate({(i + 0.5) * 360 / ticks})" />
			{/each}
		{/if}
	</svg>
	{#if !small}<span>{Math.floor(ratio * 100)}<small>%</small></span>{/if}
</div>

<style>
	.dial { display: grid; place-items: center; width: 5.75rem; flex: none; color: var(--accent); }
	.small { width: 1.375rem; }
	svg, span { grid-area: 1 / 1; }
	svg { width: 100%; aspect-ratio: 1; }
	.arc { transition: stroke-dashoffset 550ms var(--ease); }
	span { font: 400 1.375rem var(--dm); letter-spacing: -0.04em; color: var(--ink); }
	small { font: 500 0.625rem var(--ui); margin-left: 0.1rem; }
</style>
