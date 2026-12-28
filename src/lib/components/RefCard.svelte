<script lang="ts">
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Link2 from '@lucide/svelte/icons/link-2';
	import ListIcon from '@lucide/svelte/icons/list';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import Quote from '@lucide/svelte/icons/quote';
	import Star from '@lucide/svelte/icons/star';
	import User from '@lucide/svelte/icons/user';
	import X from '@lucide/svelte/icons/x';
	import { resizeCover } from '$lib/api/books';
	import type { Ref } from '$lib/api/schema';
	import { count, readTime } from '$lib/format';
	import { refHref } from '$lib/refs';
	import Avatar from './Avatar.svelte';
	import Cover from './Cover.svelte';
	import EssayCover from './EssayCover.svelte';
	import Linked from './Linked.svelte';
	import Stars from './Stars.svelte';

	/**
	 * A book, essay, review, list, comment, reader or link that somebody points at, with the passage they
	 * chose. `here` is for one that is about the page it stands on: then the passage is all there is to
	 * show. With `onremove` it is still being written, and leads nowhere yet. `quiet` is for a stranger's.
	 */
	let { of, here = false, quiet = false, onremove, onquote }: { of: Ref; here?: boolean; quiet?: boolean; onremove?: () => void; onquote?: () => void } = $props();

	const LOOKS = {
		essay: { icon: PenLine, hue: 'lilac', gone: 'This essay is no longer public.' },
		log: { icon: Star, hue: 'butter', gone: 'This review is no longer here.' },
		book: { icon: BookOpen, hue: 'sky', gone: '' },
		list: { icon: ListIcon, hue: 'apricot', gone: 'This list is no longer public.' },
		comment: { icon: MessageCircle, hue: 'sky', gone: 'This comment was deleted.' },
		link: { icon: Link2, hue: 'sage', gone: '' },
		reader: { icon: User, hue: 'rose', gone: 'This reader has left.' }
	} as const;
	const { icon: Icon, hue, gone } = $derived(LOOKS[of.kind]);
	const quote = $derived(of.gone ? null : of.kind === 'comment' ? of.body : 'quote' in of ? of.quote : null);
	const site = (url: string) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : url);
	const href = $derived(onremove ? null : refHref(of));
</script>

{#snippet inside()}
	{#if quote}<span class="quote">{quote}</span>{/if}
	{#if !here || !quote}
		<span class="line">
			{#if of.gone}<span class="tile"><Icon size={16} /></span>
			{:else if of.kind === 'essay'}
				{#if of.cover}<span class="art"><EssayCover cover={of.cover} sizes="4rem" /></span>{:else}<span class="tile"><Icon size={16} /></span>{/if}
			{:else if of.kind === 'reader' || of.kind === 'comment'}<Avatar of={of.author} size={of.kind === 'reader' ? 36 : 28} />
			{:else if of.kind === 'link'}{#if of.image}<img class="art" src={of.image} alt="" referrerpolicy="no-referrer" />{:else}<span class="tile"><Icon size={16} /></span>{/if}
			{:else}<span class="mini"><Cover src={resizeCover(of.coverUrl, 'S')} title={of.title} /></span>{/if}
			<span class="text">
				{#if of.gone}<small>{gone}</small>
				{:else if of.kind === 'essay'}<b>{of.title || 'Untitled'}</b><small>Essay by @{of.author.username}, {readTime(of.wordCount)}</small>
				{:else if of.kind === 'log'}<b>{of.title}</b><small>Review by @{of.author.username}{#if of.rating}<Stars value={of.rating} size={11} />{/if}</small>
				{:else if of.kind === 'list'}<b>{of.title}</b><small>List by @{of.author.username}, {count(of.bookCount, 'book')}</small>
				{:else if of.kind === 'comment'}<b class="name">@{of.author.username}</b><small>Comment on {of.title || 'an essay'}</small>
				{:else if of.kind === 'link'}<b>{of.title || of.url.replace(/^https?:\/\/(www\.)?/, '')}</b><small>{site(of.url)}</small>
				{:else if of.kind === 'reader'}<b class="name">@{of.author.username}</b><small>{of.bio || 'Reader'}</small>
				{:else}<b>{of.title}</b><small>{of.bookAuthor ?? 'Book'}</small>{/if}
			</span>
		</span>
	{/if}
{/snippet}

{#if of.kind === 'link' && !of.gone && !onremove}<Linked {of} {quiet} />
{:else}
<div class={['ref', { gone: of.gone, only: here && quote }]} data-hue={hue}>
	{#if href}<a {href}>{@render inside()}</a>{:else}<div class="in">{@render inside()}</div>{/if}
	{#if onquote && !of.gone && (of.kind === 'essay' || of.kind === 'log')}
		<button type="button" class="iconbtn" aria-label={quote ? 'Choose another passage' : 'Quote a passage'} title={quote ? 'Choose another passage' : 'Quote a passage'} onclick={onquote}><Quote size={16} /></button>
	{/if}
	{#if onremove}<button type="button" class="iconbtn" aria-label="Remove" title="Remove" onclick={onremove}><X size={16} /></button>{/if}
</div>
{/if}

<style>
	.ref {
		display: flex;
		align-items: center;
		min-width: 0;
		border-radius: 1rem;
		background: var(--surf);
		text-align: left;
		transition: background-color 0.2s;
	}
	.ref > :is(a, .in) {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 0.625rem;
		padding: 0.625rem 0.75rem;
	}
	.line {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
	}
	@media (hover: hover) {
		.ref:has(> a:hover) {
			background: var(--raised);
		}
	}
	.mini {
		flex: none;
		width: 1.875rem;
	}
	.art {
		flex: none;
		width: 3.25rem;
		aspect-ratio: 4 / 3;
		border-radius: 0.5rem;
		overflow: hidden;
		object-fit: cover;
	}
	.art :global(.essay-cover) {
		height: 100%;
	}
	.text {
		min-width: 0;
	}
	b {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		font: 430 1rem/1.25 var(--title);
		letter-spacing: -0.012em;
		color: var(--ink);
	}
	.name {
		font: 540 0.9375rem/1.3 var(--ui);
	}
	small {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 400 0.8125rem/1.45 var(--ui);
		color: var(--hint);
	}
	.quote {
		position: relative;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 8;
		line-clamp: 8;
		overflow: hidden;
		padding-left: 0.875rem;
		font: 400 1.0625rem/1.45 var(--text);
		white-space: pre-line;
		overflow-wrap: anywhere;
		color: var(--ink);
	}
	.quote::before {
		content: '';
		position: absolute;
		inset: 0.1875rem auto 0.1875rem 0;
		width: 3px;
		border-radius: 3px;
		background: var(--hue);
	}
	/* It stands under what it is taken from, so it needs no box of its own. */
	.only {
		background: none;
	}
	.only > :is(a, .in) {
		padding: 0.125rem 0;
	}
	.only .quote {
		color: var(--muted);
	}
	.only:has(> a:hover),
	.only:has(> a:hover) .quote {
		background: none;
		color: var(--ink);
	}
	.iconbtn {
		width: 2.25rem;
		height: 2.25rem;
	}
	.iconbtn:last-child {
		margin-right: 0.375rem;
	}
</style>
