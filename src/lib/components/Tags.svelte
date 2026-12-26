<script lang="ts">
	import { tagHref } from '$lib/links';
	let { tags }: { tags: string[] } = $props();
</script>

<ul>
	{#each tags as tag (tag)}<li><a href={tagHref(tag)}>{tag}</a></li>{/each}
</ul>

<style>
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
	}
	a {
		position: relative;
		z-index: 1;
		display: block;
		padding: 0.25rem 0.6875rem;
		border-radius: 99px;
		background: var(--btn);
		box-shadow: var(--rim);
		font: 480 0.8125rem/1.4 var(--ui);
		color: var(--muted);
		transition: background-color 0.2s, color 0.2s, scale 0.3s var(--spring);
	}
	a:hover {
		background: var(--lilac-tint);
		color: var(--lilac);
	}
	a:active {
		scale: 0.94;
	}
</style>
