<script lang="ts">
	import Link2 from '@lucide/svelte/icons/link-2';
	import type { AuthorRef, EssayCard } from '$lib/api/schema';
	import { count, readTime, shortDate } from '$lib/format';
	import { essayHref, profileHref } from '$lib/links';
	import { renderLead } from '$lib/markdown/lead';
	import { share } from '$lib/share';
	import Avatar from './Avatar.svelte';
	import Counts from './Counts.svelte';
	import SaveButton from './SaveButton.svelte';
	import Tags from './Tags.svelte';

	let {
		essay,
		author,
		featured = false,
		byline = true
	}: { essay: EssayCard & { lead?: string }; author: AuthorRef; featured?: boolean; byline?: boolean } = $props();

	const href = $derived(essayHref(author.username, essay.slug));
</script>

<article class={{ featured }}>
	<div class="meta">
		{#if byline}
			<a class="who" href={profileHref(author.username)}><Avatar of={author} size={featured ? 26 : 22} eager={featured} /><span>{author.username}</span></a>
		{/if}
		<time datetime={essay.publishedAt}>{shortDate(essay.publishedAt)}</time>
		<span class="length"><span>{count(essay.wordCount, 'word')}</span>{readTime(essay.wordCount)}</span>
		<span class="save"><SaveButton id={essay.id} title={essay.title || 'Untitled'} size={16} /></span>
		<button type="button" class="copy iconbtn" aria-label="Share {essay.title}" onclick={() => share(href, essay.title)}><Link2 size={16} strokeWidth={1.75} /></button>
	</div>
	<h2><a {href}>{essay.title || 'Untitled'}</a></h2>
	{#if essay.lead}
		<!-- Rendered by our own grammar, which escapes everything it does not recognise. -->
		<div class="excerpt">{@html renderLead(essay.lead)}</div>
	{:else if essay.excerpt}
		<p class="excerpt">{essay.excerpt}</p>
	{/if}
	{#if essay.likeCount || essay.commentCount || essay.tags?.length}<div class="counts"><Counts of={essay} />{#if essay.tags?.length}<Tags tags={essay.tags.slice(0, 3)} />{/if}</div>{/if}
</article>

<style>
	article {
		position: relative;
		padding: 1.375rem 0 1.5rem;
	}
	.meta {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		min-height: 1.75rem;
		font-size: 0.75rem;
		color: var(--hint);
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: 0.625rem;
		min-width: 0;
		font-weight: 500;
		color: var(--muted);
	}
	.who span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.who:hover {
		color: var(--ink);
	}
	time,
	.length {
		white-space: nowrap;
	}
	.length {
		display: flex;
		gap: 0.75rem;
		margin-left: auto;
	}
	/* Everything interactive sits above the title link, which covers the card. */
	.save {
		margin-block: -0.25rem;
	}
	.who,
	.save,
	.copy {
		position: relative;
		z-index: 1;
	}
	.copy {
		margin: -0.25rem -0.5rem -0.25rem -0.625rem;
		color: var(--hint);
	}
	.copy:hover {
		color: var(--ink);
	}
	h2 {
		margin-top: 0.5rem;
		font-size: 1.25rem;
		line-height: 1.3;
	}
	h2 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	article:hover h2 {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
		text-decoration-color: var(--hint);
	}
	.excerpt {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		margin-top: 0.375rem;
		overflow: hidden;
		font: 400 0.9375rem/1.6 var(--ss);
		color: var(--muted);

	}
	.counts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
		margin-top: 0.625rem;
		line-height: 1;
	}
	.featured {
		padding: 1.75rem 0 2rem;
	}
	.featured .meta {
		font-size: 0.8125rem;
	}
	.featured h2 {
		margin-top: 0.75rem;
		font-size: clamp(1.625rem, 1.25rem + 1.4vw, 2.25rem);
		line-height: 1.2;
	}
	.featured .excerpt {
		-webkit-line-clamp: 6;
		line-clamp: 6;
		margin-top: 0.625rem;
		font-size: 0.9375rem;
		line-height: 1.65;
	}
	.excerpt :global(p + p),
	.excerpt :global(* + p),
	.excerpt :global(p + *) {
		margin-top: 0.35em;
	}
	.excerpt :global(blockquote) {
		padding-left: 0.625rem;
		border-left: 2px solid var(--feed-rule);
		font-style: italic;
	}
	.excerpt :global(mark) {
		padding: 0 0.15em;
		border-radius: 2px;
		background: var(--mark);
		color: inherit;
	}
	.excerpt :global(code) {
		font: 0.85em var(--mono);
	}
	.excerpt :global(hr) {
		height: 1px;
		margin-block: 0.5em;
		background: var(--rule);
	}
	@media (max-width: 599px) {
		.length span { display: none; }
		.meta, .featured .meta { font-size: 0.75rem; }
		.featured { padding-block: 1.25rem; }
	}
	@media (max-width: 359px) {
		.length { display: none; }
		.save { margin-left: auto; }
	}
	@media (min-width: 900px) {
		h2 {
			font-size: 1.5rem;
		}
		.excerpt {
			font-size: 0.9375rem;
		}
		.featured .excerpt {
			font-size: 1rem;
		}
	}
</style>
