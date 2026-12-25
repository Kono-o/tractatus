<script lang="ts">
	import type { Snippet } from 'svelte';
	import Marble from './Marble.svelte';

	/** Nothing here yet: a blank book in coloured boards, what would be in it, and how to begin. */
	let { title, body, children }: { title: string; body?: string; children?: Snippet } = $props();
</script>

<div class="empty">
	<div class="book" aria-hidden="true"><i></i><span><Marble seed={title} across={13} /></span></div>
	<h2>{title}</h2>
	{#if body}<p>{body}</p>{/if}
	{#if children}<div class="actions">{@render children()}</div>{/if}
</div>

<style>
	.empty {
		max-width: 25rem;
		margin-inline: auto;
		padding: clamp(2.5rem, 9vh, 5.5rem) 0;
		text-align: center;
		animation: rise-in 0.5s var(--ease) backwards;
	}
	.book {
		position: relative;
		width: 4.75rem;
		height: 6.5rem;
		margin: 0 auto 1.75rem;
		perspective: 500px;
	}
	/* Pages, then the front board standing a little open. */
	.book i {
		position: absolute;
		inset: 3px 0 3px 4px;
		border-radius: 2px 5px 5px 2px;
		background: repeating-linear-gradient(90deg, #f7f4ec 0 1px, #dcd7ca 1px 2px) right / 5px 100% no-repeat, #f7f4ec;
	}
	.book span {
		position: absolute;
		inset: 0;
		border-radius: 3px 6px 6px 3px;
		overflow: hidden;
		transform-origin: left;
		transform: rotateY(-24deg);
		box-shadow: 8px 10px 24px -8px rgb(0 0 0 / 0.5);
		transition: transform 0.7s var(--ease);
	}
	.book span::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(90deg, rgb(0 0 0 / 0.28), rgb(255 255 255 / 0.25) 5%, transparent 12%);
	}
	.empty:hover .book span {
		transform: rotateY(-52deg);
	}
	h2 {
		font-size: 1.625rem;
		font-weight: 400;
		letter-spacing: -0.022em;
	}
	p {
		margin-top: 0.5rem;
		text-wrap: balance;
		color: var(--hint);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
		margin-top: 1.5rem;
	}
</style>
