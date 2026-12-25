<script lang="ts">
	import { auth } from '$lib/api/auth.svelte';
	import { myBookmarks } from '$lib/api/queries';
	import type { FeedItem, Page } from '$lib/api/schema';
	import { resource } from '$lib/resource.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import EssayRow from '$lib/components/EssayRow.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';

	const saved = resource<Page<FeedItem>>(() => auth.userId, () => myBookmarks());

	async function more() {
		const page = saved.data;
		if (!page?.nextCursor) return;
		const next = await myBookmarks({ cursor: page.nextCursor });
		saved.data = { ...next, items: [...page.items, ...next.items] };
	}
</script>

<Meta title="Saved" description="Essays you kept for later." noindex />

<SignInGate title="Saved essays" reason="Sign in to keep essays for later.">
	<div class="shell page">
		<header class="pagehead"><h1>Saved essays</h1><a class="btn" href="/">Back to feed</a></header>
		{#if saved.data}
			<div class="rows">
				{#each saved.data.items as item (item.id)}
					{#if item.kind === 'essay'}<EssayRow essay={item} author={item.author} />{/if}
				{:else}
					<Empty title="Nothing saved yet" body="Press the bookmark on an essay and it waits here."><a class="btn" href="/">Find something to read</a></Empty>
				{/each}
			</div>
			<LoadMore more={saved.data.hasMore} load={more} />
		{:else if saved.error}<LoadError message={saved.error} retry={saved.reload} />
		{:else}<Skeleton rows={5} />{/if}
	</div>
</SignInGate>

<style>
	.page {
		max-width: 50rem;
	}
</style>
