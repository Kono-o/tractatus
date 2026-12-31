<script lang="ts">
	import BookOpen from '@lucide/svelte/icons/book-open';
	import BookPlus from '@lucide/svelte/icons/book-plus';
	import CloudUpload from '@lucide/svelte/icons/cloud-upload';
	import MessagesSquare from '@lucide/svelte/icons/messages-square';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import X from '@lucide/svelte/icons/x';
	import { flip } from 'svelte/animate';
	import { auth } from '$lib/api/auth.svelte';
	import { since } from '$lib/format';
	import { unfold } from '$lib/motion';
	import { net } from '$lib/offline/net.svelte';
	import { unsentChats } from '$lib/offline/unsent';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import Eye from './Eye.svelte';
	import Note from './Note.svelte';
	import Sheet from './Sheet.svelte';

	/** What still works without a connection, and what is waiting for one. */
	let busy = $state(false);
	let tried = $state(false);
	const chats = $derived(auth.userId ? unsentChats(auth.userId).length : 0);
	const close = () => (dialogs.offline = false);
	const KEEPS = [
		[BookOpen, 'sky', 'Read', auth.signedIn ? 'Pages you have opened, your saved essays, your diary and your shelf.' : 'Pages you have opened on this device.'],
		...(auth.signedIn ? [
			[PenLine, 'violet', 'Write', 'Essays are kept here and saved to your account later.'],
			[BookPlus, 'aqua', 'Log books', 'Reviews, ratings, pages, likes and messages are sent later.']
		] as const : [])
	] as const;

	async function discard(key: string) {
		if (!(await net.discard(key)) && net.waiting.some((one) => one.key === key)) {
			toasts.error('The change is still waiting. Try removing it again.');
		}
	}

	async function again() {
		busy = true;
		tried = false;
		if (await net.check()) close();
		else tried = true;
		busy = false;
	}
</script>

<Sheet title="You are offline" onclose={close}>
	<div class="body">
		<div class="eye"><Eye open={0} mood="dozing" lively size={76} stroke={1.5} /></div>
		<ul class="keeps">
			{#each KEEPS as [Icon, hue, name, text] (name)}
				<li data-hue={hue}><span class="tile"><Icon size={18} strokeWidth={1.75} /></span><span>{name}<small>{text}</small></span></li>
			{/each}
		</ul>
		{#if net.waiting.length || chats}
			<h3>Waiting to be sent</h3>
			<ul class="waiting">
				{#each net.waiting as one (one.key)}
					<li animate:flip={{ duration: 240 }} out:unfold><CloudUpload size={16} /><span>{one.says}<small>{since(new Date(one.at).toISOString())}</small></span><button type="button" class="iconbtn" aria-label="Do not send: {one.says}" title="Do not send" onclick={() => discard(one.key)}><X size={16} /></button></li>
				{/each}
				{#if chats}<li><MessagesSquare size={16} /><span>Messages in {chats === 1 ? 'one conversation' : `${chats} conversations`}</span></li>{/if}
			</ul>
		{/if}
		<Note tone="offline" of={tried && 'Still no connection. You will be back online as soon as there is one.'} />
	</div>
	{#snippet footer()}
		<button type="button" class="btn btn--primary" disabled={busy} onclick={again}><RotateCcw size={16} />Try again</button>
	{/snippet}
</Sheet>

<style>
	.body {
		display: grid;
		gap: 1.25rem;
	}
	.eye {
		display: grid;
		place-items: center;
		padding-block: 0.25rem;
	}
	ul {
		display: grid;
		gap: 0.875rem;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		font: 480 1rem/1.3 var(--ui);
	}
	.keeps .tile {
		width: 2.5rem;
		height: 2.5rem;
	}
	li > span:not(.tile) {
		flex: 1;
		min-width: 0;
	}
	small {
		display: block;
		margin-top: 0.125rem;
		font: 400 0.875rem/1.4 var(--ui);
		color: var(--muted);
	}
	h3 {
		margin-bottom: -0.5rem;
		font: 500 0.875rem/1.3 var(--ui);
		letter-spacing: 0;
		color: var(--hint);
	}
	.waiting li > :global(svg) {
		flex: none;
		margin-inline: 0.75rem;
		color: var(--muted);
	}
</style>
