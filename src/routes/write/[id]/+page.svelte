<script lang="ts">
	import { untrack } from 'svelte';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { saveEssay, saveEssayCover } from '$lib/api/mutations';
	import { myEssay } from '$lib/api/queries';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { localCopies } from '$lib/editor/copies';
	import { EssaySession } from '$lib/editor/session.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';
	import Writer from '$lib/components/Writer.svelte';

	let { data } = $props();

	async function open(id: string, userId: string, isNew: boolean): Promise<EssaySession | null> {
		const copies = localCopies(userId);
		const deps = {
			save: saveEssay,
			saveCover: saveEssayCover,
			copies,
			onCreated: () => {
				void auth.refreshProfile();
				// The save may land after the writer has already left this page.
				if (page.params.id === id && page.url.searchParams.has('new')) replaceState(`/write/${id}`, {});
			}
		};
		if (isNew) return new EssaySession({ id }, deps);
		const essay = await myEssay(id);
		if (essay) return new EssaySession(essay, deps);
		return copies.read(id) ? new EssaySession({ id }, deps) : null;
	}

	let session = $state.raw<EssaySession | null>(null);
	let phase = $state<'loading' | 'open' | 'missing' | 'failed'>('loading');
	let message = $state('');
	let attempt = $state(0);

	// Follows the account and the address, not `isNew`: dropping ?new must not reopen the essay.
	const key = $derived(auth.userId ? `${auth.userId}/${data.id}/${attempt}` : null);
	$effect(() => {
		if (!key) return;
		let current = true;
		phase = 'loading';
		session = null;
		// `open` reads the address, which changes when ?new is dropped; tracking it would reopen mid-sentence.
		untrack(() => open(data.id, auth.userId!, data.isNew)).then(
			(opened) => {
				if (!current) return;
				session = opened;
				phase = opened ? 'open' : 'missing';
			},
			(e) => {
				if (!current) return;
				message = errorMessage(e);
				phase = 'failed';
			}
		);
		return () => (current = false);
	});
</script>

<Meta title={session?.title || 'Write'} description="" noindex />

<SignInGate title="Write" reason="Sign in to write. Drafts are private until you publish them.">
	{#if phase === 'open' && session}
		{#key session}<Writer {session} />{/key}
	{:else if phase === 'loading'}
		<div class="shell"><Skeleton rows={4} /></div>
	{:else}
		<div class="shell">
			{#if phase === 'failed'}<LoadError {message} retry={() => attempt++} />
			{:else}<Empty title="No such essay" body="It was deleted, or it belongs to someone else."><a class="btn" href="/write">Your essays</a></Empty>{/if}
		</div>
	{/if}
</SignInGate>
