<script lang="ts">
	import MessagesSquare from '@lucide/svelte/icons/messages-square';
	import { goto } from '$app/navigation';
	import { errorMessage } from '$lib/api/errors';
	import type { AuthorRef } from '$lib/api/schema';
	import { unfold } from '$lib/motion';
	import { chats } from '$lib/stores/chats.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import Note from './Note.svelte';
	import PeoplePicker from './PeoplePicker.svelte';
	import Sheet from './Sheet.svelte';

	/** One person makes a conversation, more of them a group. */
	let people = $state.raw<AuthorRef[]>([]);
	let title = $state('');
	let busy = $state(false);
	let error = $state('');
	const close = () => (dialogs.newChat = false);

	async function begin() {
		if (busy || !people.length) return;
		busy = true;
		error = '';
		try {
			const chat = await chats.start(people.map((p) => p.username), people.length > 1 ? title : '', people.length > 1);
			await goto(`/messages/${chat.id}`);
			close();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<Sheet title="New message" onclose={close}>
	<PeoplePicker bind:chosen={people} />
	{#snippet footer()}
		{#if people.length > 1}<input class="input name" transition:unfold aria-label="Name of the group" placeholder="Name the group, if you like" maxlength="60" bind:value={title} />{/if}
		<Note of={error} />
		<button type="button" class="btn btn--primary btn--block" disabled={busy || !people.length} onclick={begin}><MessagesSquare size={16} />{busy ? 'One moment…' : people.length > 1 ? `Start a group of ${people.length + 1}` : 'Write'}</button>
	{/snippet}
</Sheet>
