<script lang="ts">
	import Heart from '@lucide/svelte/icons/heart';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import type { Reactions } from '$lib/api/schema';
	import { count } from '$lib/format';

	/** Likes and comments on a card. Silent when there are none. */
	let { of }: { of: Reactions } = $props();
</script>

{#if of.likeCount || of.commentCount}
	<span class="counts">
		{#if of.likeCount}<span role="img" aria-label={count(of.likeCount, 'like')}><Heart size={14} strokeWidth={1.75} />{of.likeCount}</span>{/if}
		{#if of.commentCount}<span role="img" aria-label={count(of.commentCount, 'comment')}><MessageCircle size={14} strokeWidth={1.75} />{of.commentCount}</span>{/if}
	</span>
{/if}

<style>
	.counts {
		display: inline-flex;
		gap: 0.75rem;
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
		color: var(--hint);
	}
	.counts span {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
	}
</style>
