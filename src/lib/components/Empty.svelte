<script lang="ts">
	import type { Snippet } from 'svelte';
	let { title, body, children }: { title: string; body?: string; children?: Snippet } = $props();
</script>

<div class="empty">
	<h2>{title}</h2>
	{#if body}<p>{body}</p>{/if}
	{#if children}<div class="actions">{@render children()}</div>{/if}
</div>

<style>
	.empty {
		max-width: 24rem;
		margin-inline: auto;
		padding: clamp(2.5rem, 10vh, 6rem) 0;
		text-align: center;
	}
	h2 {
		font-size: 1.25rem;
	}
	p {
		margin-top: 0.5rem;
		color: var(--hint);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
		margin-top: 1.25rem;
	}
</style>
