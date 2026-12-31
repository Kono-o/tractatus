<script lang="ts">
	import Newspaper from '@lucide/svelte/icons/newspaper';
	import { auth } from '$lib/api/auth.svelte';
	import { myBookmarks } from '$lib/api/queries';
	import type { FeedItem, Page } from '$lib/api/schema';
	import { appendPage } from '$lib/pagination';
	import { resource } from '$lib/resource.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import EssayRow from '$lib/components/EssayRow.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';

	const saved = resource<Page<FeedItem>>(() => auth.userId, () => myBookmarks(), 'saved/');

	async function more() {
		const page = saved.data;
		if (!page?.nextCursor) return;
		const next = await myBookmarks({ cursor: page.nextCursor });
		if (saved.data === page) saved.data = appendPage(page, next);
	}
</script>

<Meta title="Saved" description="Essays you kept for later." noindex />

<SignInGate title="Saved essays" reason="Sign in to keep essays for later.">
	<div class="shell shell--narrow">
		<header class="pagehead"><h1>Saved</h1></header>
		{#if saved.data}
			<div class="rows">
				{#each saved.data.items as item (item.id)}
					{#if item.kind === 'essay'}<EssayRow essay={item} author={item.author} />{/if}
				{:else}
					<Empty title="Nothing saved yet" body="Press the bookmark on an essay and it waits here."><a class="btn" href="/"><Newspaper size={15} />Find something to read</a></Empty>
				{/each}
			</div>
			<LoadMore more={saved.data.hasMore && !!saved.data.nextCursor} load={more} />
		{:else if saved.error}<LoadError message={saved.error} retry={saved.reload} />
		{:else}<Skeleton rows={5} />{/if}
	</div>
</SignInGate>
