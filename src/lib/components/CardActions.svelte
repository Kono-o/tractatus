<script lang="ts">
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Share2 from '@lucide/svelte/icons/share-2';
	import { essayHref, reviewHref } from '$lib/links';
	import { readyToShare, share, type Sharing } from '$lib/share';
	import { dialogs, type About } from '$lib/stores/dialogs.svelte';
	import { buzz } from '$lib/touch';

	/** Send it on, or do something else with it. At the foot of every card, where the thumb is. */
	let { about, size = 18 }: { about: About; size?: number } = $props();
	const title = $derived(about.item.title || 'Untitled');

	const it = (): Sharing =>
		about.kind === 'essay'
			? [essayHref(about.author.username, about.item.slug), title, about.item.excerpt, about.item.cover]
			: [reviewHref(about.author.username, about.item.bookId), `${title}, reviewed by @${about.author.username}`, about.item.rating, about.item.review, about.item.endDate];
	const send = () => (buzz('tap'), share(...it()));
</script>

<span {@attach readyToShare(it)}>
	<button type="button" class="iconbtn" aria-label="Share {title}" title="Share" onclick={send}><Share2 {size} strokeWidth={1.75} /></button>
	<button type="button" class="iconbtn" aria-label="More about {title}" title="More" onclick={() => (buzz('tick'), (dialogs.more = { ...about }))}><Ellipsis {size} strokeWidth={1.75} /></button>
</span>

<style>
	/* Above the link that covers the card. The rounds are larger than the row they stand in. */
	span {
		position: relative;
		z-index: 1;
		display: flex;
		flex: none;
		margin: -0.5rem -0.625rem -0.5rem auto;
	}
	button {
		width: 2.5rem;
		height: 2.5rem;
		transition: color 0.2s, background-color 0.2s, scale 0.3s var(--spring);
	}
	button:active {
		scale: 0.88;
		background: var(--btn);
		color: var(--ink);
	}
</style>
