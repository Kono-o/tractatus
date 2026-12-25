<script lang="ts">
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { getList } from '$lib/api/queries';
	import { rpc } from '$lib/api/supabase';
	import { resource } from '$lib/resource.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import ListEditor from '$lib/components/ListEditor.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';

	const slug = $derived(page.params.slug!);
	const list = resource(
		() => (auth.username ? `${auth.username}/${slug}` : null),
		() => getList(rpc, auth.username!, slug)
	);
</script>

<Meta title="Edit list" description="Gather books into a list." noindex />

<SignInGate title="Edit list" reason="Sign in to edit your lists.">
	{#if list.data}
		{#key list.data.id}<ListEditor list={list.data} />{/key}
	{:else if list.error}<LoadError message={list.error} retry={list.reload} />
	{:else if list.loading}<div class="shell"><Skeleton rows={6} /></div>
	{:else}<Empty title="No such list" body="It may have been renamed or deleted."><a class="btn" href="/lists">Your lists</a></Empty>{/if}
</SignInGate>
