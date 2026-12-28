<script lang="ts">
	import type { Chat } from '$lib/api/schema';
	import Users from '@lucide/svelte/icons/users';
	import Avatar from './Avatar.svelte';

	/** Who a conversation is with: a face, or two of them for a group. */
	let { chat, size = 48 }: { chat: Chat; size?: number } = $props();
	const [first, second] = $derived(chat.people);
</script>

<span class="faces" style:--s="{size}px" aria-hidden="true">
	{#if !first}<i><Users size={size * 0.42} strokeWidth={1.75} /></i>
	{:else if chat.kind === 'pair' || !second}<Avatar of={first} {size} />
	{:else}<span class="back"><Avatar of={second} size={Math.round(size * 0.68)} /></span><span class="front"><Avatar of={first} size={Math.round(size * 0.68)} /></span>{/if}
</span>

<style>
	.faces {
		position: relative;
		flex: none;
		display: block;
		width: var(--s);
		height: var(--s);
	}
	i {
		display: grid;
		place-items: center;
		height: 100%;
		border-radius: 50%;
		background: var(--btn);
		color: var(--hint);
	}
	.back,
	.front {
		position: absolute;
	}
	.back {
		top: 0;
		right: 0;
	}
	.front {
		left: 0;
		bottom: 0;
		border-radius: 50%;
		box-shadow: 0 0 0 2.5px var(--under, var(--bg));
	}
</style>
