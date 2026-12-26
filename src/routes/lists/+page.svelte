<script lang="ts">
	import LibraryNav from '$lib/components/LibraryNav.svelte';
	import Plus from '@lucide/svelte/icons/plus';
	import ListPlus from '@lucide/svelte/icons/list-plus';
	import { auth } from '$lib/api/auth.svelte';
	import { listLists } from '$lib/api/queries';
	import { rpc } from '$lib/api/supabase';
	import { count } from '$lib/format';
	import { editListHref } from '$lib/links';
	import { resource } from '$lib/resource.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import ListCard from '$lib/components/ListCard.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';

	const lists = resource(
		() => auth.username,
		() => listLists(rpc, auth.username!)
	);
</script>

<Meta title="Your lists" description="Books that belong together." noindex />

<SignInGate title="Your lists" reason="Sign in to gather books into lists.">
	<div class="shell library-page">
		<LibraryNav />
		<header class="pagehead">
			<div>
				<h1>Lists</h1>
				<p>{lists.data?.length ? count(lists.data.length, 'list') : 'Books that belong together'}</p>
			</div>
			<a class="btn" href="/lists/new"><Plus size={16} />New list</a>
		</header>
		{#if lists.error}<LoadError message={lists.error} retry={lists.reload} />
		{:else if !lists.data}<Skeleton kind="lists" rows={6} />
		{:else if !lists.data.length}
			<Empty title="No lists yet" body="Favourites of the year, books for a long train ride, everything about whales."><a class="btn btn--primary" href="/lists/new"><ListPlus size={16} />Make a list</a></Empty>
		{:else}
			<div class="grid">
				{#each lists.data as list (list.id)}<ListCard {list} byline={false} href={list.isPublic ? undefined : editListHref(list.slug)} />{/each}
			</div>
		{/if}
	</div>
</SignInGate>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr));
		gap: 2.5rem;
		padding-top: 0.5rem;
	}
</style>
