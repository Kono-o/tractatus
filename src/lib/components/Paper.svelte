<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A page of plain reading: about, privacy, terms. */
	let { title, updated, children }: { title: string; updated?: string; children: Snippet } = $props();
</script>

<article class="shell">
	<header>
		<h1>{title}</h1>
		{#if updated}<p>Last changed {updated}</p>{/if}
	</header>
	<div class="prose">{@render children()}</div>
</article>

<style>
	article {
		max-width: calc(40rem + 2 * var(--pad));
		padding-block: clamp(2rem, 7vh, 4rem) 2rem;
	}
	header {
		margin-bottom: 2rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid var(--rule);
	}
	h1 {
		font-size: clamp(1.75rem, 1.25rem + 2.4vw, 2.5rem);
		line-height: 1.12;
	}
	header p {
		margin-top: 0.5rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.prose {
		font-size: 1.0625rem;
	}
</style>
