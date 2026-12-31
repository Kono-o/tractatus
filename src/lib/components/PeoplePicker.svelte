<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import X from '@lucide/svelte/icons/x';
	import { auth } from '$lib/api/auth.svelte';
	import { listFollows, searchReaders } from '$lib/api/queries';
	import type { AuthorRef } from '$lib/api/schema';
	import { rpc } from '$lib/api/supabase';
	import { errorMessage } from '$lib/api/errors';
	import { arrows } from '$lib/arrows';
	import { unfold } from '$lib/motion';
	import { resource } from '$lib/resource.svelte';
	import { chats } from '$lib/stores/chats.svelte';
	import { social } from '$lib/stores/social.svelte';
	import Avatar from './Avatar.svelte';
	import Note from './Note.svelte';
	import SearchField from './SearchField.svelte';
	import Skeleton from './Skeleton.svelte';

	/** Readers to choose from: those one writes with or follows, and anybody by name. */
	let { chosen = $bindable([]), without = [], most = 31 }: { chosen?: AuthorRef[]; without?: string[]; most?: number } = $props();

	const known = resource<AuthorRef[]>(
		() => auth.username,
		async () => (await listFollows(rpc, auth.username!, 'following', { limit: 50 })).items,
		'people/'
	);
	let query = $state('');
	const typed = $derived(query.trim().replace(/^@/, ''));
	let found = $state.raw<{ for: string; people: AuthorRef[] } | null>(null);
	let error = $state('');
	$effect(() => {
		const words = typed;
		error = '';
		if (!words) return void (found = null);
		let current = true;
		const timer = setTimeout(() => searchReaders(rpc, words, 20).then((people) => current && (found = { for: words, people }), (e) => current && (error = errorMessage(e))), 220);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});
	const near = $derived([...chats.items.filter((c) => c.kind === 'pair' && !c.asked).flatMap((c) => c.people), ...(known.data ?? [])]);
	const shown = $derived.by(() => {
		const mine = typed ? near.filter((p) => p.username.includes(typed.toLowerCase())) : near;
		const seen = new Set<string>([auth.userId ?? '', ...without]);
		return [...mine, ...(typed && found?.for === typed ? found.people : [])].filter((p) => !social.blocks(p.userId) && !seen.has(p.userId) && seen.add(p.userId));
	});
	const busy = $derived(Boolean(typed) && found?.for !== typed && !error);
	const has = (p: AuthorRef) => chosen.some((c) => c.userId === p.userId);
	function toggle({ userId, username, avatarUrl, avatarSeed }: AuthorRef) {
		chosen = chosen.some((c) => c.userId === userId) ? chosen.filter((c) => c.userId !== userId) : [...chosen, { userId, username, avatarUrl, avatarSeed }];
		query = '';
	}
</script>

<div {@attach arrows} data-busy={busy}>
	<SearchField small bind:value={query} label="Find a reader" placeholder="Username" {busy} data-autofocus />
	{#if chosen.length}
		<ul class="chosen" transition:unfold aria-label="Chosen">
			{#each chosen as person (person.userId)}<li transition:unfold={{ axis: 'x', duration: 200 }}><button type="button" aria-label="Remove @{person.username}" onclick={() => toggle(person)}><Avatar of={person} size={24} />@{person.username}<X size={13} /></button></li>{/each}
		</ul>
	{/if}
	<div class="results">
		<Note of={error} top="0.75rem" />
		{#if shown.length}
			<ul>
				{#each shown as person (person.userId)}
					{const on = $derived(has(person))}
					<li><button type="button" class="person" data-item aria-pressed={on} disabled={!on && chosen.length >= most} onclick={() => toggle(person)}><Avatar of={person} size={40} /><b>@{person.username}</b><i class={{ on }}>{#if on}<Check size={14} strokeWidth={2.5} />{/if}</i></button></li>
				{/each}
			</ul>
		{:else if busy || (!typed && !known.data && !known.error)}<Skeleton kind="people" rows={4} />
		{:else}<p>{typed ? `There is no reader called @${typed}.` : 'Follow somebody and they are listed here. Until then, search by username.'}</p>{/if}
	</div>
</div>

<style>
	.chosen {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		margin-top: 0.75rem;
	}
	.chosen button {
		display: flex;
		align-items: center;
		gap: 0.4375rem;
		padding: 0.25rem 0.625rem 0.25rem 0.25rem;
		border-radius: 99px;
		background: var(--btn);
		font: 520 0.8125rem var(--ui);
		white-space: nowrap;
	}
	.results {
		min-height: min(17rem, 42dvh);
		margin-top: 0.5rem;
	}
	.person {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		width: calc(100% + 1.25rem);
		margin-inline: -0.625rem;
		padding: 0.4375rem 0.625rem;
		border-radius: var(--radius);
		text-align: left;
		transition: background-color 0.15s;
	}
	.person:is(:hover, :focus-visible):not(:disabled) {
		outline: none;
		background: var(--surf);
	}
	.person:disabled {
		opacity: 0.45;
	}
	b {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		font: 520 0.9375rem var(--ui);
	}
	i {
		display: grid;
		place-items: center;
		width: 1.375rem;
		height: 1.375rem;
		border: 1.5px solid var(--feed-rule);
		border-radius: 50%;
		transition: background-color 0.2s, border-color 0.2s;
	}
	i.on {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--bg);
	}
	p {
		padding-top: 0.75rem;
		color: var(--hint);
	}
</style>
