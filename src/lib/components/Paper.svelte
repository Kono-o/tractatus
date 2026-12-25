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
		padding-block: clamp(2.25rem, 8vh, 4.5rem) 2rem;
	}
	header {
		margin-bottom: 2.25rem;
	}
	h1 {
		font-size: clamp(2.375rem, 1.6rem + 3vw, 3.75rem);
		font-weight: 370;
		line-height: 1.02;
		letter-spacing: -0.032em;
	}
	header p {
		margin-top: 0.75rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
</style>
