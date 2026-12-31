<script lang="ts">
	import Newspaper from '@lucide/svelte/icons/newspaper';
	import { listFollows } from '$lib/api/queries';
	import { publicRpc } from '$lib/api/rpc';
	import type { AuthorRef, Follower, Page } from '$lib/api/schema';
	import { profileHref } from '$lib/links';
	import { appendPage } from '$lib/pagination';
	import { resource } from '$lib/resource.svelte';
	import Avatar from './Avatar.svelte';
	import Empty from './Empty.svelte';
	import FollowButton from './FollowButton.svelte';
	import LoadError from './LoadError.svelte';
	import LoadMore from './LoadMore.svelte';
	import Skeleton from './Skeleton.svelte';

	let { profile, kind, mine }: { profile: AuthorRef; kind: 'followers' | 'following'; mine: boolean } = $props();
	const read = (cursor: string | null = null) => listFollows(publicRpc(fetch), profile.username, kind, { cursor });
	const people = resource<Page<Follower>>(() => `${profile.username}/${kind}`, () => read());

	async function more() {
		const page = people.data;
		if (!page?.nextCursor) return;
		const next = await read(page.nextCursor);
		if (people.data === page) people.data = appendPage(page, next);
	}
</script>

<h2 class="sr-only">{kind === 'followers' ? 'Followers' : 'Following'}</h2>
{#if people.data}
	<ul class="rows">
		{#each people.data.items as person, i (person.id)}
			<li class="arrive" style:--i={i}>
				<a href={profileHref(person.username)}><Avatar of={person} size={44} /><span><b>@{person.username}</b>{#if person.bio}<small>{person.bio}</small>{/if}</span></a>
				<FollowButton {person} />
			</li>
		{/each}
	</ul>
	{#if !people.data.items.length}
		<Empty title={kind === 'followers' ? 'No followers yet' : 'Not following anyone yet'} body={mine && kind === 'following' ? 'Follow a reader and their essays and reviews gather in your feed.' : undefined}>
			{#if mine && kind === 'following'}<a class="btn" href="/"><Newspaper size={15} />Find someone to read</a>{/if}
		</Empty>
	{/if}
	<LoadMore more={people.data.hasMore && !!people.data.nextCursor} load={more} />
{:else if people.error}
	<LoadError message={people.error} retry={people.reload} />
{:else}
	<Skeleton kind="people" rows={5} />
{/if}

<style>
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-block: 0.875rem;
	}
	a {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		min-width: 0;
	}
	li a span {
		display: grid;
		min-width: 0;
	}
	b {
		font: 440 1.125rem/1.3 var(--title);
	}
	a:hover b {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	small {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.875rem;
		color: var(--hint);
	}
</style>
