<script lang="ts">
	import { tagHref } from '$lib/links';
	let { tags }: { tags: string[] } = $props();
</script>

<ul>
	{#each tags as tag (tag)}<li><a href={tagHref(tag)}>#{tag}</a></li>{/each}
</ul>

<style>
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem 0.875rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	a {
		position: relative;
		z-index: 1;
	}
	a:hover {
		color: var(--ink);
	}
</style>
