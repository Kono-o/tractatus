<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import { lasting, minutes, timeKinds } from '$lib/year';
	import Field from './Field.svelte';

	/** One square for every hour, or every ten minutes while there are few. */
	let { y }: { y: Year } = $props();
	const each = $derived(minutes(y) < 60 * 12 ? 10 : 60);
	const kinds = $derived(timeKinds(y));
	const parts = $derived(kinds.map(({ hue, min }) => ({ hue, n: Math.max(1, Math.round(min / each)) })));
</script>

<div class="hours">
	<div class="field"><Field {parts} /></div>
	<ul>
		{#each kinds as { name, hue, min } (name)}<li><i style:background="var(--{hue})"></i>{name}<b>{lasting(min).n.toLocaleString('en-GB')} {lasting(min).unit}</b></li>{/each}
	</ul>
	<p>A square is {each === 60 ? 'an hour' : 'ten minutes'}</p>
</div>

<style>
	.hours {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto auto;
		gap: 1rem;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1.375rem;
		font: 500 0.9375rem/1.3 var(--ui);
		color: var(--muted);
		animation: fade-in 0.6s 1.4s backwards;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.4375rem;
	}
	i {
		width: 0.75rem;
		height: 0.75rem;
		border-radius: 0.1875rem;
	}
	b {
		font-weight: 560;
		color: var(--ink);
	}
	p {
		margin-top: -0.5rem;
		font: 0.8125rem/1.3 var(--ui);
		color: var(--hint);
		animation: fade-in 0.6s 1.6s backwards;
	}
</style>
