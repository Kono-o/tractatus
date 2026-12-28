<script lang="ts">
	import BellOff from '@lucide/svelte/icons/bell-off';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import { flip } from 'svelte/animate';
	import { prefersReducedMotion } from 'svelte/motion';
	import type { Chat } from '$lib/api/schema';
	import { ago } from '$lib/format';
	import { NAMES } from '$lib/refs';
	import { chats, titleOf } from '$lib/stores/chats.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import ChatFace from './ChatFace.svelte';
	import Empty from './Empty.svelte';
	import LoadError from './LoadError.svelte';
	import LoadMore from './LoadMore.svelte';
	import Skeleton from './Skeleton.svelte';

	/** All conversations, newest first. Those of strangers wait at the top until they are answered. */
	let { at }: { at?: string } = $props();
	$effect(() => chats.watch());
	const asked = $derived(chats.items.filter((c) => c.asked));
	const rest = $derived(chats.items.filter((c) => !c.asked));

	function said({ last, kind }: Chat): string {
		if (!last) return '';
		if (last.kind === 'event') return last.body;
		const who = last.mine ? 'You: ' : kind === 'group' ? `@${last.username}: ` : '';
		if (last.deleted) return `${who}Message deleted`;
		return who + (last.body.replace(/\s+/g, ' ') || `Sent ${NAMES[last.what ?? 'book']}`);
	}
</script>

{#snippet row(chat: Chat)}
	<a href="/messages/{chat.id}" class={{ fresh: chat.unread && !chat.muted }} aria-current={chat.id === at ? 'page' : undefined}>
		<ChatFace {chat} size={48} />
		<span>
			<b>{titleOf(chat)}</b>
			<small>{said(chat)}</small>
		</span>
		<span class="end">
			<time datetime={chat.lastAt}>{ago(chat.lastAt)}</time>
			{#if chat.unread}<i class={{ muted: chat.muted }}>{chat.unread > 99 ? '99+' : chat.unread}<span class="sr-only"> new</span></i>{:else if chat.muted}<BellOff size={13} aria-label="Muted" />{/if}
		</span>
	</a>
{/snippet}

<header class="pagehead">
	<h1>Messages</h1>
	<button type="button" class="btn" onclick={() => (dialogs.newChat = true)}><PenLine size={15} />New</button>
</header>

{#if chats.items.length}
	{#if asked.length}
		<h2 class="section-title">Requests <small>{asked.length}</small></h2>
		<ul>{#each asked as chat (chat.id)}<li>{@render row(chat)}</li>{/each}</ul>
		{#if rest.length}<h2 class="section-title">Conversations</h2>{/if}
	{/if}
	<ul>{#each rest as chat, i (chat.id)}<li class="arrive" style:--i={i} animate:flip={{ duration: prefersReducedMotion.current ? 0 : 320 }}>{@render row(chat)}</li>{/each}</ul>
	<LoadMore more={Boolean(chats.next)} load={() => chats.more()} />
{:else if chats.status === 'failed'}<LoadError message={chats.error} retry={() => chats.load()} />
{:else if chats.status === 'ready'}
	<Empty title="No messages yet" body="Write to another reader, or start a group. You can send each other books, essays and reviews.">
		<button type="button" class="btn btn--primary" onclick={() => (dialogs.newChat = true)}><PenLine size={15} />New message</button>
	</Empty>
{:else}<Skeleton kind="people" rows={7} />{/if}

<style>
	.pagehead {
		align-items: center;
		flex-wrap: nowrap;
		padding-block: clamp(0.875rem, 2.4vw, 1.5rem) 0.75rem;
	}
	.pagehead h1 {
		font-size: clamp(1.875rem, 1.6rem + 0.8vw, 2.125rem);
	}
	.section-title {
		justify-content: flex-start;
		gap: 0.5rem;
		padding: 0.5rem 0 0.25rem;
		font-size: 1.0625rem;
	}
	a {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.875rem;
		margin-inline: -0.625rem;
		padding: 0.625rem;
		border-radius: 1.125rem;
		transition: background-color 0.15s, scale 0.3s var(--spring);
	}
	a:active {
		scale: 0.985;
	}
	@media (hover: hover) {
		a:hover {
			background: var(--surf);
			--under: var(--surf);
		}
	}
	a[aria-current] {
		background: var(--btn);
		--under: var(--btn);
	}
	b,
	small {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	b {
		font: 520 0.9375rem/1.35 var(--ui);
	}
	small {
		font-size: 0.875rem;
		color: var(--hint);
	}
	.fresh b {
		font-weight: 620;
	}
	.fresh small {
		color: var(--ink);
	}
	.end {
		display: grid;
		justify-items: end;
		align-content: center;
		gap: 0.25rem;
		min-height: 2.5rem;
		color: var(--hint);
	}
	time {
		font-size: 0.75rem;
		white-space: nowrap;
	}
	i {
		min-width: 1.25rem;
		padding-inline: 0.375rem;
		border-radius: 99px;
		background: var(--accent);
		font: 600 0.75rem/1.25rem var(--ui);
		font-variant-numeric: tabular-nums;
		text-align: center;
		color: var(--bg);
	}
	i.muted {
		background: var(--btn);
		color: var(--hint);
	}
	@media (min-width: 900px) {
		.pagehead,
		.section-title {
			padding-inline: 0.75rem 0.25rem;
		}
		a {
			margin-inline: 0;
		}
	}
</style>
