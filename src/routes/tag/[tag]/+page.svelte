<script lang="ts">
	import { getTagFeed } from '$lib/api/queries';
	import { publicRpc } from '$lib/api/rpc';
	import { pager } from '$lib/feed.svelte';
	import { social } from '$lib/stores/social.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import EssayRow from '$lib/components/EssayRow.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Tags from '$lib/components/Tags.svelte';

	let { data: loaded } = $props();
	const data = $derived(loaded.view.value);
	const feed = pager(
		() => loaded.view, 'feed',
		(cursor) => getTagFeed(publicRpc(fetch), data.tag, { cursor })
	);
</script>

<Meta title="Essays on {data.tag.replaceAll('-', ' ')}" image="/api/og/tag/{data.tag}" description="Essays about {data.tag.replaceAll('-', ' ')} on Tractatus." noindex={!data.feed.items.length} />

<div class="shell shell--narrow">
	<header class="pagehead"><h1 class="tag">{data.tag.replaceAll('-', ' ')}</h1></header>
	<div class="rows">
		{#each feed.items as item (item.id)}
			{#if item.kind === 'essay' && !social.blocks(item.author.userId)}<EssayRow essay={item} author={item.author} />{/if}
		{:else}
			<Empty title="Nothing here yet" body="No published essay carries this tag." />
		{/each}
	</div>
	<LoadMore more={feed.more} load={feed.load} />
	{#if data.others.length}
		<h2 class="section-title">Other topics</h2>
		<Tags tags={data.others.map((t) => t.tag)} />
	{/if}
</div>

<style>
	.tag::first-letter {
		text-transform: uppercase;
	}
	.section-title {
		margin-top: 2rem;
	}
</style>
