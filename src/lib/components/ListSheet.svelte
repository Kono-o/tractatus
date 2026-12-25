<script lang="ts">
	import Lock from '@lucide/svelte/icons/lock';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { saveList, setInList } from '$lib/api/mutations';
	import { listLists } from '$lib/api/queries';
	import type { BookList } from '$lib/api/schema';
	import { rpc } from '$lib/api/supabase';
	import { count } from '$lib/format';
	import { resource } from '$lib/resource.svelte';
	import { dialogs, type LogTarget } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import LoadError from './LoadError.svelte';
	import Sheet from './Sheet.svelte';
	import Skeleton from './Skeleton.svelte';

	/** Puts one book in, or takes it out of, any of your lists. */
	let { book }: { book: LogTarget } = $props();

	const lists = resource<BookList[]>(
		() => (auth.username ? `${auth.username}/${book.bookId}` : null),
		() => listLists(rpc, auth.username!, book.bookId)
	);
	let title = $state('');
	let error = $state('');
	let busy = $state<string | null>(null);

	const patch = (id: string, on: boolean) =>
		(lists.data = lists.data?.map((l) => (l.id === id ? { ...l, has: on, bookCount: l.bookCount + (on ? 1 : -1) } : l)));

	async function toggle(list: BookList) {
		if (busy) return;
		const on = !list.has;
		busy = list.id;
		error = '';
		patch(list.id, on);
		try {
			const result = await setInList(list.id, book, on);
			if (!result.ok) throw new Error(result.message);
		} catch (e) {
			patch(list.id, !on);
			error = errorMessage(e);
		} finally {
			busy = null;
		}
	}

	async function create(event: SubmitEvent) {
		event.preventDefault();
		if (!title.trim() || busy) return;
		busy = 'new';
		error = '';
		try {
			const result = await saveList({ id: null, title, description: '', ranked: false, isPublic: true, books: [{ ...book, note: '' }] });
			if (!result.ok) throw new Error(result.message);
			toasts.show(`Added to “${title.trim()}”`);
			dialogs.lists = null;
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = null;
		}
	}
</script>

<Sheet title="Add to a list" onclose={() => (dialogs.lists = null)}>
	{#if lists.error}<LoadError message={lists.error} retry={lists.reload} />
	{:else if !lists.data}<Skeleton rows={3} />
	{:else}
		<ul>
			{#each lists.data as list (list.id)}
				<li>
					<label>
						<input type="checkbox" checked={list.has} disabled={busy === list.id} onchange={() => toggle(list)} />
						<span><b>{list.title}</b><small>{count(list.bookCount, 'book')}{#if !list.isPublic}<Lock size={11} aria-label="Private" />{/if}</small></span>
					</label>
				</li>
			{/each}
		</ul>
		<form onsubmit={create}>
			<input class="input" aria-label="New list" placeholder={lists.data.length ? 'Or start a new list' : 'Name your first list'} maxlength="120" bind:value={title} />
			<button type="submit" class="btn" disabled={!title.trim() || busy === 'new'}>Create</button>
		</form>
	{/if}
	{#if error}<p class="alert" role="alert">{error}</p>{/if}
</Sheet>

<style>
	label {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		padding-block: 0.625rem;
	}
	li + li {
		border-top: 1px solid var(--rule);
	}
	input[type='checkbox'] {
		width: 1.125rem;
		height: 1.125rem;
		accent-color: var(--accent);
	}
	b {
		display: block;
		font: 400 0.9375rem/1.3 var(--dm);
	}
	small {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		font-size: 0.75rem;
		color: var(--hint);
	}
	form {
		display: flex;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
	.alert {
		margin-top: 0.75rem;
	}
</style>
