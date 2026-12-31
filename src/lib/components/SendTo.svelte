<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Search from '@lucide/svelte/icons/search';
	import Send from '@lucide/svelte/icons/send';
	import type { AuthorRef, Ref } from '$lib/api/schema';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { swap, unfold } from '$lib/motion';
	import { chats, sendTo, titleOf } from '$lib/stores/chats.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import ChatFace from './ChatFace.svelte';
	import PeoplePicker from './PeoplePicker.svelte';

	/** Sends something to people here: the conversations there are in a row, and anybody else by name. */
	let { what, ondone, open = false }: { what: () => Promise<Ref | null> | Ref | null; ondone: () => void; /** Shows the names at once, for a sheet with nothing else in it. */ open?: boolean } = $props();

	let chosen = $state.raw<string[]>([]);
	let others = $state.raw<AuthorRef[]>([]);
	let searching = $state<boolean | null>(null);
	let words = $state('');
	let busy = $state(false);
	$effect(() => void chats.load());
	const near = $derived(chats.items.filter((c) => !c.asked && c.people.length).slice(0, 12));
	const looking = $derived(searching ?? (open && chats.status === 'ready' && !near.length));
	const many = $derived(chosen.length + others.length);

	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (busy || !many) return;
		const owner = auth.userId;
		const targets = [...chosen.map((chat) => ({ chat })), ...others.map(({ username }) => ({ username }))];
		const body = words;
		busy = true;
		try {
			const ref = await what();
			if (owner !== auth.userId) return;
			if (!ref) throw new Error('This cannot be sent here. Copy the link instead.');
			const problems = await sendTo(targets, body, [ref]);
			if (owner !== auth.userId) return;
			if (problems.length === targets.length) throw new Error(problems[0]);
			buzz('done');
			ondone();
			if (problems.length) toasts.error(`Not sent to everybody. ${problems[0]}`);
			else toasts.show('Sent', { mark: 'done' });
		} catch (e) {
			toasts.error(errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<form onsubmit={send}>
	{#if near.length || !looking}
		<ul aria-label="Send to">
			<li><button type="button" aria-pressed={looking} onclick={() => (searching = !looking)}><i><Search size={20} strokeWidth={1.75} /></i><span>{near.length ? 'Others' : 'A reader'}</span></button></li>
			{#each near as chat (chat.id)}
				{const on = $derived(chosen.includes(chat.id))}
				<li><button type="button" aria-pressed={on} onclick={() => (buzz('tick'), (chosen = on ? chosen.filter((c) => c !== chat.id) : [...chosen, chat.id]))}><span class={['face', { on }]}><ChatFace {chat} size={52} />{#if on}<b in:swap><Check size={13} strokeWidth={3} /></b>{/if}</span><span>{titleOf(chat)}</span></button></li>
			{/each}
		</ul>
	{/if}
	{#if looking}<div class="find" transition:unfold><PeoplePicker bind:chosen={others} /></div>{/if}
	{#if many}
		<div class="say" transition:unfold>
			<input class="input" aria-label="Add a message" placeholder="Add a message" maxlength="4000" bind:value={words} />
			<button class="btn btn--primary" disabled={busy}><Send size={15} />{busy ? 'Sending…' : 'Send'}</button>
		</div>
	{/if}
</form>

<style>
	form {
		--under: var(--card);
	}
	ul {
		display: flex;
		gap: 0.25rem;
		margin-inline: -1.5rem;
		padding: 0.375rem 1.125rem;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
	}
	li {
		flex: none;
		width: 4.75rem;
	}
	li button {
		display: grid;
		justify-items: center;
		gap: 0.4375rem;
		width: 100%;
		font: 480 0.75rem/1.25 var(--ui);
		color: var(--muted);
		transition: color 0.2s;
	}
	li button > span:last-child {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	li [aria-pressed='true'] {
		color: var(--ink);
	}
	i {
		display: grid;
		place-items: center;
		width: 3.25rem;
		height: 3.25rem;
		border-radius: 50%;
		background: var(--btn);
		color: var(--ink);
		transition: background-color 0.2s, color 0.2s;
	}
	li [aria-pressed='true'] i {
		background: var(--accent);
		color: var(--bg);
	}
	.face {
		position: relative;
		transition: scale 0.35s var(--spring);
	}
	.face.on {
		scale: 0.92;
	}
	.face b {
		position: absolute;
		right: -0.125rem;
		bottom: -0.125rem;
		display: grid;
		place-items: center;
		width: 1.375rem;
		height: 1.375rem;
		border-radius: 50%;
		background: var(--accent);
		color: var(--bg);
		box-shadow: 0 0 0 2.5px var(--card);
	}
	.find {
		padding-top: 0.625rem;
	}
	.say {
		display: flex;
		gap: 0.5rem;
		padding-block: 0.625rem 0.375rem;
	}
	.say .input {
		border-radius: 99px;
		padding-inline: 1.125rem;
	}
	@media (max-width: 639px) {
		ul {
			margin-inline: calc(-1 * var(--pad));
			padding-inline: calc(var(--pad) - 0.75rem);
		}
	}
</style>
