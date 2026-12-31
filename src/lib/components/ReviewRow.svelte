<script lang="ts">
	import Heart from '@lucide/svelte/icons/heart';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { resizeCover } from '$lib/api/books';
	import { auth } from '$lib/api/auth.svelte';
	import { prefs } from '$lib/stores/prefs.svelte';
	import type { AuthorRef, LogCard } from '$lib/api/schema';
	import { shortDate } from '$lib/format';
	import { focus } from '$lib/motion';
	import { bookHref, profileHref, reviewHref } from '$lib/links';
	import Avatar from './Avatar.svelte';
	import CardActions from './CardActions.svelte';
	import Counts from './Counts.svelte';
	import Cover from './Cover.svelte';
	import Stars from './Stars.svelte';

	/** One reader's log of one book. `compact` is for the rail beside the feed; a book's own page need not repeat the book. */
	let {
		log,
		author,
		byline = true,
		compact = false,
		showBook = true
	}: { log: LogCard; author: AuthorRef; byline?: boolean; compact?: boolean; showBook?: boolean } = $props();

	let revealed = $state(false);
	/** Nobody can spoil a book for themselves. */
	const hidden = $derived(Boolean(log.spoilers) && !revealed && !prefs.spoilers && auth.userId !== author.userId);
	const at = $derived(!log.endDate && log.page && log.pageCount ? `, ${Math.min(100, Math.max(0, Math.round((log.page / log.pageCount) * 100)))}% in` : '');
	const when = $derived(log.endDate ?? log.createdAt);
	const marked = $derived(Boolean(log.rating || log.liked || log.reread || !log.endDate || !byline || (!compact && !log.review)));
</script>

<!-- At the bottom right, which is beside the stars when nothing was written. -->
{#snippet acts()}<CardActions about={{ kind: 'log', item: log, author }} />{/snippet}

<article class={{ compact, bare: !showBook }}>
	{#if showBook}
	<a class="cover" href={bookHref(log.bookId)} tabindex="-1" aria-hidden="true">
		<Cover src={resizeCover(log.coverUrl, compact ? 'S' : 'M')} title={log.title} />
	</a>
	{/if}
	<div class="text">
		{#if byline}
			<div class="meta">
				<a class="who" href={profileHref(author.username)}><Avatar of={author} size={compact ? 18 : 24} />@{author.username}</a>
				{#if showBook}<time datetime={when}>{shortDate(when)}</time>
				{:else}<a class="permalink" href={reviewHref(author.username, log.bookId)}><time datetime={when}>{shortDate(when)}</time></a>{/if}
			</div>
		{/if}
		{#if showBook}<h3><a href={reviewHref(author.username, log.bookId)}>{log.title}</a></h3>{/if}
		{#if showBook && !compact && log.bookAuthor}<p class="by">{log.bookAuthor}</p>{/if}
		{#if marked}<div class="marks">
			{#if log.rating}<Stars value={log.rating} size={compact ? 11 : 13} />{/if}
			{#if log.liked}<Heart size={compact ? 11 : 13} fill="var(--heart)" color="var(--heart)" aria-label="Loved it" />{/if}
			{#if log.reread}<RotateCcw size={compact ? 11 : 12} aria-label="Reread" />{/if}
			{#if !log.endDate}<span>Reading{at}</span>{/if}
			{#if !byline}<time datetime={when}>{shortDate(when)}</time>{/if}
			{#if !compact && !log.review}<Counts of={log} />{@render acts()}{/if}
		</div>{/if}
		{#if !compact && log.review}
			{#if hidden}<p class="warns"><EyeOff size={14} />This review gives things away. <button type="button" class="link" onclick={() => (revealed = true)}>Show it</button></p>
			{:else}<p class="review" in:focus>{log.review}</p>{/if}
			<div class="foot"><Counts of={log} />{@render acts()}</div>
		{/if}
	</div>
</article>

<style>
	article {
		position: relative;
		display: grid;
		grid-template-columns: 4.5rem minmax(0, 1fr);
		gap: 0.9375rem;
		align-items: start;
		padding: 0.875rem 0;
	}
	.meta {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		margin-bottom: 0.25rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.who {
		position: relative;
		z-index: 1;
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		font-weight: 520;
		color: var(--ink);
	}
	:is(.who, .permalink):hover {
		text-decoration: underline;
		text-decoration-color: var(--hint);
		text-underline-offset: 0.2em;
	}
	h3 {
		font-size: 1.25rem;
	}
	.bare {
		grid-template-columns: minmax(0, 1fr);
	}
	h3 a {
		background: linear-gradient(currentColor, currentColor) 0 100% / 0 1px no-repeat;
		transition: background-size 0.45s var(--ease);
	}
	article:hover h3 a {
		background-size: 100% 1px;
	}
	.permalink::after,
	h3 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.cover {
		position: relative;
		z-index: 1;
	}
	.by {
		font-size: 0.875rem;
		color: var(--hint);
	}
	.marks {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 1.125rem;
		margin-top: 0.25rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.marks > :global(.lucide-heart) {
		filter: drop-shadow(0 0 4px color-mix(in srgb, var(--heart) 50%, transparent));
	}
	.review {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		margin-top: 0.375rem;
		font: 400 1rem/1.45 var(--text);
		color: var(--muted);
	}
	.foot {
		display: flex;
		align-items: center;
		min-height: 1.75rem;
		margin-top: 0.375rem;
	}
	.warns {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.375rem;
		margin-top: 0.375rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.warns button {
		position: relative;
		z-index: 1;
		color: var(--ink);
	}
	.compact {
		grid-template-columns: 2.5rem minmax(0, 1fr);
		gap: 0.875rem;
		padding: 0.6875rem 0;
	}
	.compact .meta {
		margin-bottom: 0.125rem;
		font-size: 0.75rem;
		justify-content: space-between;
	}
	.compact .who {
		gap: 0.375rem;
		font-weight: 480;
		color: var(--muted);
	}
	.compact h3 {
		font-size: 1.0625rem;
		line-height: 1.25;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.compact .marks {
		margin-top: 0.1875rem;
	}
	@media (min-width: 900px) {
		article:not(.compact, .bare) {
			grid-template-columns: 5rem minmax(0, 1fr);
		}
	}
</style>
