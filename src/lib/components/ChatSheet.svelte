<script lang="ts">
	import Ban from '@lucide/svelte/icons/ban';
	import Bell from '@lucide/svelte/icons/bell';
	import BellOff from '@lucide/svelte/icons/bell-off';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import UserMinus from '@lucide/svelte/icons/user-minus';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { addToChat, removeFromChat, renameChat } from '$lib/api/mutations';
	import type { AuthorRef, Chat } from '$lib/api/schema';
	import { profileHref } from '$lib/links';
	import { chats } from '$lib/stores/chats.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Avatar from './Avatar.svelte';
	import Confirm from './Confirm.svelte';
	import Note from './Note.svelte';
	import PeoplePicker from './PeoplePicker.svelte';
	import Sheet from './Sheet.svelte';

	/** Who is in a conversation, and what one can do about it. */
	let { chat, onclose }: { chat: Chat; onclose: () => void } = $props();
	const group = $derived(chat.kind === 'group');
	const runs = $derived(chat.ownerId === auth.userId);
	const talk = $derived(chats.talk(chat.id));

	// svelte-ignore state_referenced_locally
	let title = $state(chat.title);
	let adding = $state(false);
	let fresh = $state.raw<AuthorRef[]>([]);
	let busy = $state(false);
	let error = $state('');
	let leaving = $state(false);
	let removing = $state.raw<AuthorRef | null>(null);

	async function run(work: () => Promise<{ ok: boolean; message?: string } | void>) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			const result = await work();
			if (result && !result.ok) throw new Error(result.message);
			await talk.refresh();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
	const rename = (event: SubmitEvent) => {
		event.preventDefault();
		void run(() => renameChat(chat.id, title));
	};
	const add = () =>
		run(async () => {
			const result = await addToChat(chat.id, fresh.map((p) => p.username));
			if (result.ok) (adding = false), (fresh = []);
			return result;
		});
	async function leave() {
		await chats.leave(chat.id);
		onclose();
		await goto('/messages');
		toasts.show(group ? 'You left the group' : 'Conversation deleted', { mark: group ? 'out' : 'gone' });
	}
</script>

{#if adding}
	<Sheet title="Add to the group" onclose={() => (adding = false)}>
		<PeoplePicker bind:chosen={fresh} without={chat.people.map((p) => p.userId)} most={31 - chat.people.length} />
		{#snippet footer()}
			<Note of={error} />
			<button type="button" class="btn btn--primary btn--block" disabled={!fresh.length || busy} onclick={add}><UserPlus size={16} />{busy ? 'Adding…' : 'Add'}</button>
		{/snippet}
	</Sheet>
{:else}
	<Sheet title={group ? 'Group' : 'Conversation'} {onclose}>
		{#if group && runs}
			<form onsubmit={rename}>
				<input class="input" aria-label="Name of the group" placeholder="Name of the group" maxlength="60" bind:value={title} />
				{#if title.trim() !== chat.title}<button class="btn btn--primary" disabled={busy}>Save</button>{/if}
			</form>
		{/if}
		<Note of={error} top="0.5rem" />
		<ul>
			{#each chat.people as person (person.userId)}
				<li>
					<a href={profileHref(person.username)} onclick={onclose}><Avatar of={person} size={40} /><span><b>@{person.username}</b>{#if person.asked || person.userId === chat.ownerId}<small>{person.asked ? 'Has not answered yet' : 'Runs the group'}</small>{/if}</span></a>
					{#if runs && group}<button type="button" class="iconbtn" aria-label="Remove @{person.username}" title="Remove" onclick={() => (removing = person)}><UserMinus size={17} /></button>{/if}
				</li>
			{/each}
			{#if group && auth.profile}<li><span class="me"><Avatar of={auth.profile} size={40} /><span><b>You</b>{#if runs}<small>You run the group</small>{/if}</span></span></li>{/if}
		</ul>
		<div class="choices">
			{#if group && chat.people.length < 31}<button type="button" data-hue="sky" onclick={() => (adding = true)}><span class="tile"><UserPlus size={17} /></span>Add people</button>{/if}
			<button type="button" data-hue="butter" aria-pressed={chat.muted} onclick={() => run(() => chats.mute(chat.id, !chat.muted))}><span class="tile">{#if chat.muted}<Bell size={17} />{:else}<BellOff size={17} />{/if}</span><span>{chat.muted ? 'Unmute' : 'Mute'}<small>{chat.muted ? 'It counts as new again when somebody writes' : 'No dot when somebody writes'}</small></span></button>
			<button type="button" data-hue="apricot" onclick={() => (leaving = true)}><span class="tile">{#if group}<LogOut size={17} />{:else}<Trash2 size={17} />{/if}</span><span>{group ? 'Leave the group' : 'Delete for me'}{#if !group}<small>@{chat.people[0]?.username ?? 'The other'} keeps their copy</small>{/if}</span></button>
			{#if !group && chat.people[0]}<button type="button" data-hue="rose" onclick={() => ((dialogs.block = chat.people[0]), onclose())}><span class="tile"><Ban size={17} /></span>Block @{chat.people[0].username}</button>{/if}
		</div>
	</Sheet>
{/if}
{#if leaving}
	<Confirm title={group ? 'Leave this group?' : 'Delete this conversation?'} body={group ? 'You will not see it any more. Somebody in it can add you again.' : 'It is deleted for you only. If one of you writes again, it starts empty.'} action={group ? 'Leave' : 'Delete'} icon={group ? LogOut : Trash2} onconfirm={leave} onclose={() => (leaving = false)} />
{/if}
{#if removing}
	{const person = $derived(removing)}
	<Confirm title="Remove @{person.username}?" body="They will not see what is written from now on." action="Remove" icon={UserMinus} onconfirm={async () => {
		const result = await removeFromChat(chat.id, person.username);
		if (!result.ok) throw new Error(result.message);
		await talk.refresh();
	}} onclose={() => (removing = null)} />
{/if}

<style>
	form {
		display: flex;
		gap: 0.5rem;
		margin-bottom: 0.5rem;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	li > :is(a, .me) {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.875rem;
		padding-block: 0.4375rem;
	}
	b,
	small {
		display: block;
	}
	b {
		font: 520 0.9375rem/1.35 var(--ui);
	}
	small {
		font: 400 0.8125rem/1.4 var(--ui);
		color: var(--hint);
	}
	.choices {
		display: grid;
		margin-top: 0.75rem;
	}
	.choices button {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		margin-inline: -0.5rem;
		padding: 0.5rem;
		border-radius: 1rem;
		font: 500 0.9375rem/1.35 var(--ui);
		text-align: left;
		transition: background-color 0.15s;
	}
	.choices button:hover {
		background: var(--surf);
	}
</style>
