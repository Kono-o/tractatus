<script lang="ts">
	import LogIn from '@lucide/svelte/icons/log-in';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import { auth } from '$lib/api/auth.svelte';
	import { followingFeed } from '$lib/api/queries';
	import type { FeedItem, Page } from '$lib/api/schema';
	import { appendPage } from '$lib/pagination';
	import { resource } from '$lib/resource.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import Empty from './Empty.svelte';
	import EssayRow from './EssayRow.svelte';
	import LoadError from './LoadError.svelte';
	import LoadMore from './LoadMore.svelte';
	import ReviewRow from './ReviewRow.svelte';
	import Skeleton from './Skeleton.svelte';

	/** Essays and reviews by the people you follow, newest first. */
	const feed = resource<Page<FeedItem>>(() => auth.userId, () => followingFeed(), 'following/');

	async function more() {
		const page = feed.data;
		if (!page?.nextCursor) return;
		const next = await followingFeed({ cursor: page.nextCursor });
		if (feed.data === page) feed.data = appendPage(page, next);
	}
</script>

{#if auth.ready && !auth.signedIn}
	<Empty title="Your own feed" body="Follow readers and what they publish gathers here.">
		<button type="button" class="btn btn--primary" onclick={() => (dialogs.signIn = { reason: '' })}><LogIn size={15} />Sign in</button>
	</Empty>
{:else if feed.data}
	<div class="rows">
		{#each feed.data.items as item (item.id)}
			{#if !social.blocks(item.author.userId)}
				{#if item.kind === 'essay'}<EssayRow essay={item} author={item.author} />{:else}<ReviewRow log={item} author={item.author} />{/if}
			{/if}
		{:else}
			<Empty title="Quiet in here" body="Follow readers and what they publish gathers here."><a class="btn" href="/search?in=readers"><UserPlus size={15} />Find readers</a></Empty>
		{/each}
	</div>
	<LoadMore more={feed.data.hasMore && !!feed.data.nextCursor} load={more} />
{:else if feed.error}
	<LoadError message={feed.error} retry={feed.reload} />
{:else}
	<Skeleton rows={5} />
{/if}
