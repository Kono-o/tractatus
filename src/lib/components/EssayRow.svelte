<script lang="ts">
	import type { AuthorRef, EssayCard } from '$lib/api/schema';
	import { count, readTime, shortDate } from '$lib/format';
	import { essayHref, profileHref } from '$lib/links';
	import { renderLead } from '$lib/markdown/lead';
	import Avatar from './Avatar.svelte';
	import Counts from './Counts.svelte';
	import EssayCover from './EssayCover.svelte';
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
	{#if essay.cover && featured}<span class="hero"><EssayCover cover={essay.cover} sizes="(min-width: 46rem) 44rem, 100vw" eager /></span>{/if}
	<div class="meta">
		{#if byline}
			<a class="who" href={profileHref(author.username)}><Avatar of={author} size={featured ? 28 : 24} eager={featured} /><span>{author.username}</span></a>
		{/if}
		<time datetime={essay.publishedAt}>{shortDate(essay.publishedAt)}</time>
		<span class="length"><span>{count(essay.wordCount, 'word')}</span>{readTime(essay.wordCount)}</span>
		<span class="save"><SaveButton id={essay.id} title={essay.title || 'Untitled'} size={17} /></span>
	</div>
	<div class="row">
		<div class="words">
			<h2><a {href}>{essay.title || 'Untitled'}</a></h2>
			{#if essay.lead}
				<!-- Rendered by our own grammar, which escapes everything it does not recognise. -->
				<div class="excerpt">{@html renderLead(essay.lead)}</div>
			{:else if essay.excerpt}
				<p class="excerpt">{essay.excerpt}</p>
			{/if}
			{#if essay.likeCount || essay.commentCount || essay.tags?.length}<div class="counts"><Counts of={essay} />{#if essay.tags?.length}<Tags tags={essay.tags.slice(0, 3)} />{/if}</div>{/if}
		</div>
		{#if essay.cover && !featured}<span class="thumb"><EssayCover cover={essay.cover} sizes="(min-width: 600px) 11rem, 6rem" /></span>{/if}
	</div>
</article>

<style>
	article {
		position: relative;
		padding: 0.875rem 0 1rem;
	}
	.meta {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		min-height: 1.75rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		font-weight: 520;
		color: var(--ink);
	}
	.who span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.who:hover {
		text-decoration: underline;
		text-decoration-color: var(--hint);
		text-underline-offset: 0.2em;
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
	.who,
	.save {
		position: relative;
		z-index: 1;
	}
	.save {
		margin: -0.375rem -0.625rem -0.375rem -0.25rem;
	}
	.row {
		display: flex;
		align-items: flex-start;
		gap: 1.75rem;
	}
	.words {
		flex: 1;
		min-width: 0;
	}
	.thumb {
		flex: none;
		width: 11rem;
		aspect-ratio: 3 / 2;
		margin-top: 0.5rem;
		border-radius: 0.875rem;
	}
	.hero {
		display: block;
		aspect-ratio: 2;
		margin-bottom: 0.75rem;
		border-radius: 1.25rem;
	}
	article:hover :is(.thumb, .hero) :global(img) {
		scale: 1.035;
	}
	h2 {
		margin-top: 0.25rem;
		font-size: 1.4375rem;
		line-height: 1.2;
	}
	h2 a {
		background: linear-gradient(currentColor, currentColor) 0 100% / 0 1px no-repeat;
		transition: background-size 0.45s var(--ease);
	}
	article:hover h2 a {
		background-size: 100% 1px;
	}
	h2 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.excerpt {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		margin-top: 0.3125rem;
		overflow: hidden;
		font: 400 1.0625rem/1.45 var(--text);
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
		padding: 1rem 0 1.25rem;
	}
	.featured h2 {
		margin-top: 0.375rem;
		font-size: clamp(1.875rem, 1.4rem + 2vw, 2.75rem);
		font-weight: 380;
		line-height: 1.05;
		letter-spacing: -0.028em;
	}
	.featured .excerpt {
		-webkit-line-clamp: 6;
		line-clamp: 6;
		margin-top: 0.5rem;
	}
	.hero ~ .row .excerpt {
		-webkit-line-clamp: 4;
		line-clamp: 4;
	}
	.excerpt :global(p + p),
	.excerpt :global(* + p),
	.excerpt :global(p + *) {
		margin-top: 0.35em;
	}
	.excerpt :global(blockquote) {
		padding-left: 0.75rem;
		border-left: 2px solid var(--lilac);
		font-style: italic;
	}
	.excerpt :global(mark) {
		padding: 0 0.15em;
		border-radius: 3px;
		background: var(--mark);
		color: inherit;
	}
	.excerpt :global(code) {
		font: 0.8em var(--mono);
	}
	.excerpt :global(hr) {
		height: 1px;
		margin-block: 0.5em;
		background: var(--rule);
	}
	@media (max-width: 599px) {
		.length span { display: none; }
		.featured { padding-block: 0.75rem 1rem; }
		.featured .excerpt { -webkit-line-clamp: 4; line-clamp: 4; }
		.row { gap: 0.875rem; }
		.thumb { width: 5.25rem; aspect-ratio: 1; margin-top: 0.375rem; border-radius: 0.75rem; }
		.hero { aspect-ratio: 16 / 9; border-radius: 1.125rem; }
	}
	@media (max-width: 359px) {
		.length { display: none; }
		.save { margin-left: auto; }
	}
</style>
