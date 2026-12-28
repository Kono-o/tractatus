<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import Avatar from '../Avatar.svelte';
	import Field from './Field.svelte';

	/** Everyone who said something, around whoever said it most, or around the reader. */
	let { y, own }: { y: Year; own: boolean } = $props();
	const closest = $derived(own ? y.people.closest : null);
	const n = $derived(Math.min(900, y.people.heard || y.people.followers));
	const few = $derived(n < 40);
	const parts = $derived.by(() => {
		const rose = Math.ceil(n * 0.62);
		return [{ n: rose, hue: 'rose' }, { n: n - rose, hue: 'apricot' }];
	});
</script>

<div class="company">
	<div class="round"><Field {parts} as="seeds" hole={few ? 0.6 : 0.34} lasts={2200} /></div>
	<div class={['middle', { few }]}><Avatar of={closest ?? y.reader} size={320} eager /></div>
	{#if closest}<p>You and <b>@{closest.username}</b> talked the most</p>{/if}
</div>

<style>
	.company {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		place-items: center;
		gap: 1rem;
	}
	.round,
	.middle {
		--all: min(100cqw, 100cqh - 2.75rem);
		grid-area: 1 / 1;
	}
	.round {
		width: var(--all);
		height: var(--all);
		animation: about 90s linear infinite;
	}
	.middle {
		width: calc(var(--all) * 0.27);
		animation: pop 0.8s 0.2s var(--spring) backwards;
	}
	.middle.few {
		width: calc(var(--all) * 0.48);
	}
	.middle :global(.avatar) {
		width: 100%;
		height: auto;
		aspect-ratio: 1;
	}
	p {
		font: 1.125rem/1.3 var(--text);
		color: var(--muted);
		text-align: center;
		animation: fade-in 0.6s 1.4s backwards;
	}
	p b {
		font: 480 1.1875rem/1.2 var(--title);
		color: var(--ink);
	}
	@keyframes about {
		to {
			rotate: 360deg;
		}
	}
	@keyframes pop {
		from {
			scale: 0;
		}
	}
</style>
