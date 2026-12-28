<script lang="ts">
	import { onMount } from 'svelte';
	import { cloth } from '$lib/cloth';
	import { expected, forecast, seconds, share, type Errand } from '$lib/pace';
	import Eye from './Eye.svelte';

	/**
	 * Books that are on their way from the catalogue: blank ones that somebody is leafing through, how long
	 * it has been, and how long it usually takes. `began` is when they were asked for, if not just now.
	 */
	let { errand = 'search', rows = 4, wide = false, began, words = 'Looking through Open Library' }: { errand?: Errand; rows?: number; wide?: boolean; began?: number; words?: string } = $props();

	const BLANKS = ['Ethics', 'Logos', 'Monad', 'Ousia', 'Qualia', 'Telos', 'Noumenon', 'Praxis'].map((title) => cloth(title).pale);
	// svelte-ignore state_referenced_locally
	const usual = expected(errand);
	let now = $state(0);
	let start = $state(0);
	const elapsed = $derived(Math.max(0, now - (began ?? start)));

	onMount(() => {
		now = start = performance.now();
		const timer = setInterval(() => (now = performance.now()), 100);
		return () => clearInterval(timer);
	});
</script>

<div class={['finding', { wide }]} role="status" aria-label={words}>
	<div class="how" aria-hidden="true">
		<Eye open={1} from={0} mood="searching" size={18} />
		<span>{words}</span>
		<span class="time"><b>{seconds(elapsed)}</b> {forecast(elapsed, usual)}</span>
		<i class="track"><i class="flow" style:scale="{share(elapsed, usual).toFixed(3)} 1"></i></i>
	</div>
	{#if rows}
		<ul aria-hidden="true">
			{#each { length: rows }, i (i)}
				<li style:--i={i} style:--board={BLANKS[i % BLANKS.length]}>
					<span class="book"><i></i><i></i><i></i></span>
					<span class="lines"><i style:width="{44 + ((i * 23) % 38)}%"></i><i style:width="{24 + ((i * 17) % 22)}%"></i></span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	/* What answers at once never shows it. */
	.finding {
		animation: fade-in 0.3s 0.1s backwards;
	}
	.how {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.625rem 0 0.75rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.how > span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.time {
		margin-left: auto;
		font-variant-numeric: tabular-nums;
	}
	.time b {
		margin-right: 0.25rem;
		font-weight: 540;
		color: var(--ink);
	}
	.track {
		position: absolute;
		inset: auto 0 0.25rem;
		height: 2px;
		border-radius: 2px;
		overflow: hidden;
		background: var(--btn);
	}
	.flow {
		height: 100%;
		--from: var(--sky);
		--to: var(--violet);
		transform-origin: left;
		transition: scale 0.16s linear;
	}
	li {
		display: grid;
		grid-template-columns: 2.25rem minmax(0, 1fr);
		align-items: center;
		gap: 0.875rem;
		padding-block: 0.5rem;
	}
	.lines {
		display: grid;
		gap: 0.5rem;
	}
	.lines i {
		position: relative;
		height: 0.8125rem;
		border-radius: 99px;
		overflow: hidden;
		background: var(--btn);
	}
	.lines i + i {
		height: 0.625rem;
	}
	/* A light goes over the words that are not there yet, from the first row to the last. */
	.lines i::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(100deg, transparent 20%, color-mix(in srgb, var(--board) 42%, transparent) 50%, transparent 80%);
		translate: -100% 0;
		animation: pass 1.9s cubic-bezier(0.4, 0, 0.3, 1) calc(var(--i) * 130ms) infinite;
	}
	@keyframes pass {
		60%, to { translate: 100% 0; }
	}
	.book {
		position: relative;
		aspect-ratio: 2 / 3;
		perspective: 14rem;
	}
	.book i {
		position: absolute;
		inset: 0;
		border-radius: 2px 4px 4px 2px;
		transform-origin: left;
	}
	/* The back and the pages lie still. A leaf turns, and then the board after it. */
	.book i:first-child {
		inset: 1px 0 1px 1px;
		background: repeating-linear-gradient(90deg, #f2eee5 0 1px, #d8d3c6 1px 2px) right / 3px 100% no-repeat, #e9e4d8;
	}
	.book i:nth-child(2) {
		inset: 1px 2px 1px 1px;
		background: linear-gradient(90deg, #d8d3c6, #f7f4ec 30%);
		animation: leaf 1.9s ease-in-out calc(var(--i) * 130ms + 90ms) infinite;
	}
	.book i:last-child {
		background: linear-gradient(90deg, rgb(0 0 0 / 0.22), rgb(255 255 255 / 0.18) 7%, transparent 14%), var(--board);
		animation: board 1.9s ease-in-out calc(var(--i) * 130ms) infinite;
	}
	@keyframes board {
		0%, 72%, to { transform: none; }
		34% { transform: rotateY(-58deg); }
	}
	@keyframes leaf {
		0%, 74%, to { transform: none; }
		38% { transform: rotateY(-34deg); }
	}
	.wide li {
		grid-template-columns: 3.5rem minmax(0, 1fr);
		padding-block: 0.625rem;
	}
	@media (min-width: 900px) {
		.wide ul {
			display: grid;
			grid-template-columns: 1fr 1fr;
			column-gap: 3rem;
		}
		.wide li {
			grid-template-columns: 4rem minmax(0, 1fr);
		}
	}
	@media (max-width: 420px) {
		.how > span:not(.time) {
			display: none;
		}
		.time {
			margin-left: 0;
		}
	}
</style>
