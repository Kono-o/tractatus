<script lang="ts">
	import Lock from '@lucide/svelte/icons/lock';
	import Plus from '@lucide/svelte/icons/plus';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { saveList, setInList } from '$lib/api/mutations';
	import { listLists } from '$lib/api/queries';
	import type { BookList } from '$lib/api/schema';
	import { rpc } from '$lib/api/supabase';
	import { count } from '$lib/format';
	import { resource } from '$lib/resource.svelte';
	import { dialogs, type LogTarget } from '$lib/stores/dialogs.svelte';
	import LoadError from './LoadError.svelte';
	import Note from './Note.svelte';
	import Sheet from './Sheet.svelte';
	import Skeleton from './Skeleton.svelte';

	/** Puts one book in, or takes it out of, any of your lists. */
	let { book }: { book: LogTarget } = $props();

	const lists = resource<BookList[]>(
		() => (auth.username ? `${auth.username}/${book.bookId}` : null),
		() => listLists(rpc, auth.username!, book.bookId)
	);
	const owner = auth.userId;
	const target = dialogs.lists;
	const current = () => !!owner && owner === auth.userId && dialogs.lists === target;
	let title = $state('');
	let error = $state('');
	let busy = $state<string | null>(null);

	const patch = (id: string, on: boolean) =>
		(lists.data = lists.data?.map((l) => (l.id === id && !!l.has !== on ? { ...l, has: on, bookCount: Math.max(0, l.bookCount + (on ? 1 : -1)) } : l)));

	async function toggle(list: BookList) {
		if (busy || !current()) return;
		const on = !list.has;
		busy = list.id;
		error = '';
		patch(list.id, on);
		try {
			const result = await setInList(list.id, book, on);
			if (!current()) return;
			if (!result.ok) throw new Error(result.message);
			patch(list.id, result.on);
		} catch (e) {
			if (!current()) return;
			patch(list.id, !on);
			error = errorMessage(e);
		} finally {
			busy = null;
		}
	}

	async function create(event: SubmitEvent) {
		event.preventDefault();
		if (!title.trim() || busy || !current()) return;
		busy = 'new';
		error = '';
		try {
			const result = await saveList({ id: null, title, description: '', ranked: false, isPublic: true, books: [{ ...book, note: '' }] });
			if (!result.ok) throw new Error(result.message);
			if (current()) dialogs.lists = null;
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = null;
		}
	}
</script>

<Sheet title="Add to a list" onclose={() => !busy && current() && (dialogs.lists = null)}>
	{#if lists.error}<LoadError message={lists.error} retry={lists.reload} />
	{:else if !lists.data}<Skeleton kind="people" rows={3} />
	{:else}
		<ul>
			{#each lists.data as list (list.id)}
				<li>
					<label>
						<input type="checkbox" checked={list.has} disabled={!!busy} onchange={() => toggle(list)} />
						<span><b>{list.title}</b><small>{count(list.bookCount, 'book')}{#if !list.isPublic}<Lock size={11} aria-label="Private" />{/if}</small></span>
					</label>
				</li>
			{/each}
		</ul>
		<form onsubmit={create}>
			<input class="input" disabled={!!busy} aria-label="New list" placeholder={lists.data.length ? 'Or start a new list' : 'Name your first list'} maxlength="120" bind:value={title} />
			<button type="submit" class="btn" disabled={!title.trim() || !!busy}><Plus size={15} />Create</button>
		</form>
	{/if}
	<Note of={error} top="0.75rem" />
</Sheet>

<style>
	label {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		padding-block: 0.625rem;
	}
	li + li {
		border-top: 1px solid;
		border-image: var(--hair);
	}
	b {
		display: block;
		font: 430 1.125rem/1.3 var(--title);
	}
	small {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	form {
		display: flex;
		gap: 0.5rem;
		margin-top: 1rem;
	}
</style>
