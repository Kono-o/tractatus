<script lang="ts">
	import 'katex/dist/katex.min.css';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Share2 from '@lucide/svelte/icons/share-2';
	import { longDate, readTime, shortDate } from '$lib/format';
	import { essayHref, profileHref } from '$lib/links';
	import { alive } from '$lib/markdown/alive';
	import { essayRef } from '$lib/refs';
	import { readyToShare, share, type Sharing } from '$lib/share';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { auth } from '$lib/api/auth.svelte';
	import { count as countTime, finished } from '$lib/stores/clock';
	import { light } from '$lib/stores/light.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Discussion from '$lib/components/Discussion.svelte';
	import Eye from '$lib/components/Eye.svelte';
	import EssayCover from '$lib/components/EssayCover.svelte';
	import FollowButton from '$lib/components/FollowButton.svelte';
	import Lightbox from '$lib/components/Lightbox.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import { prefs } from '$lib/stores/prefs.svelte';
	import QuoteBar from '$lib/components/QuoteBar.svelte';
	import ReadingTools from '$lib/components/ReadingTools.svelte';
	import Tags from '$lib/components/Tags.svelte';

	let { data: loaded } = $props();
	const data = $derived(loaded.view.value);
	const essay = $derived(data.essay);
	const author = $derived(essay.author);
	const toc = $derived(data.rendered.toc.length > 2 ? data.rendered.toc : []);
	const top = $derived(Math.min(...toc.map((t) => t.depth)));

	const sharing = (): Sharing => [essayHref(author.username, essay.slug), essay.title || 'Untitled', essay.rev, essay.cover];
	const shareIt = () => share(...sharing());

	let article = $state<HTMLElement>();
	let bar = $state<HTMLElement>();
	let active = $state('');
	let prose = $state<HTMLElement>();
	let talk = $state<Discussion>();

	const scale = $derived(prefs.reading);
	let done = $state(false);
	const mine = $derived(author.userId === auth.userId);
	$effect(() => countTime('reading', () => (mine ? null : { essay: essay.id })));
	function finish(node: HTMLElement) {
		void data.essay.id;
		done = false;
		// Only at the middle of the screen, where it is seen.
		const observer = new IntersectionObserver(([seen]) => {
			if (!seen.isIntersecting) return;
			observer.disconnect();
			if (!mine) finished(data.essay.id);
			setTimeout(() => ((done = true), light.swell()), 500);
		}, { rootMargin: '0px 0px -25% 0px', threshold: 1 });
		observer.observe(node);
		return () => observer.disconnect();
	}
	let picture = $state.raw<{ src: string; alt: string; from: HTMLElement } | null>(null);

	function onclick(event: MouseEvent) {
		const image = event.target;
		if (image instanceof HTMLImageElement && !image.closest('a, .embed') && image.naturalWidth) picture = { src: image.currentSrc || image.src, alt: image.alt, from: image };
	}

	/** One listener for both the progress line and the current section. */
	function track() {
		if (!article || !bar) return;
		const { top: y, height } = article.getBoundingClientRect();
		const room = height - innerHeight * 0.6;
		bar.style.scale = `${room > 0 ? Math.max(0, Math.min(1, -y / room)) : 1} 1`;
		let current = '';
		for (const { id } of toc) {
			const heading = document.getElementById(id);
			if (heading && heading.getBoundingClientRect().top < 140) current = id;
		}
		active = current;
	}

	$effect(() => {
		void data.essay.id;
		track();
	});
</script>

<svelte:window onscroll={track} onresize={track} />

<Meta
	title={essay.title || 'Untitled'}
	description={essay.excerpt || `An essay by @${author.username}`}
	image="/api/og/@{author.username}/{essay.slug}?v={essay.rev}{essay.cover ? `-${essay.cover.url.length}${essay.cover.url.slice(-24).replace(/\W/g, '')}` : ''}"
	imageAlt="{essay.title} by @{author.username}"
	type="article"
	feed="{profileHref(author.username)}/feed.xml"
	schema={{
		'@type': 'Article',
		headline: essay.title || 'Untitled',
		...(essay.cover ? { image: essay.cover.url } : {}),
		wordCount: essay.wordCount,
		datePublished: essay.publishedAt,
		dateModified: essay.updatedAt,
		author: { '@type': 'Person', name: `@${author.username}`, url: profileHref(author.username) }
	}}
	publishedAt={essay.publishedAt}
	modifiedAt={essay.updatedAt}
	author="@{author.username}"
/>

{#snippet contents()}
	<ol>
		{#each toc as { id, text, depth } (id)}
			<li style:padding-left="{(depth - top) * 0.75}rem"><a href="#{id}" aria-current={active === id ? 'location' : undefined}>{text}</a></li>
		{/each}
	</ol>
{/snippet}

<div class="progress flow" bind:this={bar} aria-hidden="true"></div>

<div class="shell layout">
	<nav class="toc" aria-label="Contents">
		{#if toc.length}
			<h2 class="section-title">Contents</h2>
			{@render contents()}
		{/if}
	</nav>

	<article bind:this={article}>
		{#if essay.cover}<div class="hero"><EssayCover cover={essay.cover} sizes="(min-width: 54rem) 54rem, 100vw" eager /></div>{/if}
		<header>
			<h1>{essay.title || 'Untitled'}</h1>
			<div class="byline">
				<a href={profileHref(author.username)} tabindex="-1" aria-hidden="true"><Avatar of={author} size={44} eager /></a>
				<div>
					<a href={profileHref(author.username)}>@{author.username}</a>
					<p><time datetime={essay.publishedAt}>{longDate(essay.publishedAt)}</time><span>{readTime(essay.wordCount)}</span></p>
				</div>
				<span class="tools">
					<ReadingTools />
					<button type="button" class="iconbtn" aria-label="Share" title="Share" onclick={shareIt} {@attach readyToShare(sharing)}><Share2 size={18} strokeWidth={1.75} /></button>
					<button type="button" class="iconbtn" aria-label="More" title="More" onclick={() => (dialogs.more = { kind: 'essay', item: essay, author })}><Ellipsis size={18} strokeWidth={1.75} /></button>
				</span>
			</div>
		</header>

		{#if toc.length}
			<details class="inline-toc">
				<summary>Contents<ChevronDown size={16} /></summary>
				{@render contents()}
			</details>
		{/if}

		<!-- The buttons inside are real buttons; this only listens for their clicks. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="prose" bind:this={prose} style:zoom={scale === '1' ? undefined : scale} {onclick} {@attach alive(theme.light ? 'light' : 'dark', data.rendered.html)}>{@html data.rendered.html}</div>
		<!-- It has been open all along, and shuts when there is no more to read. -->
		<div class={['end', { done }]} {@attach finish} aria-hidden="true"><Eye open={done ? 0 : 1} size={34} stroke={1.5} /></div>

		<footer>
			{#if essay.tags?.length}<div class="topics"><Tags tags={essay.tags} /></div>{/if}
			<div class="author">
				<a href={profileHref(author.username)}>
					<Avatar of={author} size={52} />
					<span><small>Written by</small><b>@{author.username}</b></span>
				</a>
				<FollowButton person={author} />
			</div>
			<div class="after">
				{#key `${essay.id}/${auth.userId}`}<Discussion bind:this={talk} about={essayRef(essay, author)} onshare={shareIt} />{/key}
			</div>
			{#if data.more.length}
				<h2 class="section-title">More from @{author.username}</h2>
				<ul class="rows">
					{#each data.more as other (other.id)}
						<li><a href={essayHref(author.username, other.slug)}><b>{other.title}</b><span>{shortDate(other.publishedAt)}</span></a></li>
					{/each}
				</ul>
			{/if}
		</footer>
	</article>
</div>

<QuoteBar root={prose} of={essayRef(essay, author)} oncomment={(quote) => talk?.quote(quote)} />
{#if picture}<Lightbox {...picture} onclose={() => (picture = null)} />{/if}

<style>
	.progress {
		position: fixed;
		z-index: 21;
		top: calc(var(--header-h) + var(--safe-top) - 1px);
		left: 0;
		width: 100%;
		height: 2px;
		--from: var(--sky);
		--to: var(--violet);
		transform-origin: left;
		scale: 0 1;
	}
	.end {
		display: grid;
		place-items: center;
		margin-top: 1.75rem;
		color: var(--hint);
		transition: color 0.8s, filter 0.8s;
	}
	.end.done {
		color: var(--ink);
		filter: drop-shadow(0 0 12px color-mix(in srgb, var(--lilac) 65%, transparent));
	}
	.toc {
		display: none;
	}
	article {
		width: 100%;
		max-width: 42rem;
		margin-inline: auto;
		padding-block: 1.5rem 1rem;
	}
	.hero {
		aspect-ratio: 2;
		margin: -0.75rem calc(-1 * var(--out)) 2.25rem;
		border-radius: 1.5rem;
	}
	h1 {
		font-size: clamp(2.375rem, 1.6rem + 3.4vw, 4rem);
		font-weight: 370;
		line-height: 1.02;
		letter-spacing: -0.032em;
	}
	header {
		margin-bottom: 1.125rem;
		padding-bottom: 0.5rem;
		border-bottom: 1px solid;
		border-image: var(--hair);
	}
	.byline {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.375rem 0.75rem;
		margin-top: 0.875rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.byline p {
		display: flex;
		gap: 0.875rem;
		white-space: nowrap;
	}
	.byline > div > a {
		font-size: 0.9375rem;
		font-weight: 520;
		color: var(--ink);
	}
	.tools {
		display: flex;
		margin-left: auto;
		margin-right: -0.625rem;
	}
	.topics {
		margin-bottom: 1.125rem;
	}
	.inline-toc {
		margin: -0.5rem 0 1.25rem;
		padding-bottom: 0.625rem;
		border-bottom: 1px solid;
		border-image: var(--hair);
		font-size: 0.875rem;
		color: var(--muted);
	}
	.inline-toc summary {
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-block: 0.375rem;
		font-weight: 520;
		list-style: none;
	}
	.inline-toc summary::-webkit-details-marker {
		display: none;
	}
	.inline-toc summary :global(svg) {
		color: var(--hint);
		transition: rotate 0.3s var(--ease);
	}
	.inline-toc[open] summary :global(svg) {
		rotate: 180deg;
	}
	/* Opens and shuts at an even pace where the browser can animate to an unknown height. */
	@supports (interpolate-size: allow-keywords) {
		.inline-toc {
			interpolate-size: allow-keywords;
		}
		.inline-toc::details-content {
			height: 0;
			overflow: hidden;
			transition: height 0.35s var(--ease), content-visibility 0.35s allow-discrete;
		}
		.inline-toc[open]::details-content {
			height: auto;
		}
	}
	.inline-toc a {
		display: block;
		padding-block: 0.4375rem;
	}
	.prose :global(:not(a) > img) {
		cursor: zoom-in;
	}
	.after {
		margin-bottom: 1.75rem;
	}
	footer {
		margin-top: 1.75rem;
		padding-top: 1.125rem;
		border-top: 1px solid;
		border-image: var(--hair);
	}
	.author {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1.375rem;
	}
	.author a {
		display: inline-flex;
		align-items: center;
		gap: 0.875rem;
	}
	.author span {
		display: grid;
	}
	.author small {
		font-size: 0.75rem;
		color: var(--hint);
	}
	.author b {
		font: 430 1.3125rem/1.25 var(--title);
	}
	footer li a {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		padding-block: 0.625rem;
	}
	footer li b {
		font: 430 1.1875rem/1.3 var(--title);
	}
	footer li a:hover b {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}
	footer li span {
		flex: none;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	/* Up to the edges, and up to the header. */
	@media (max-width: 720px) {
		.hero {
			aspect-ratio: 16 / 9;
			margin: -2.5rem calc(-1 * var(--pad)) 1.125rem;
			border-radius: 0;
			/* It comes out of the light at the top, and its foot goes over into the page. */
			mask-image: linear-gradient(transparent, #000 5rem 72%, transparent);
		}
	}
	@media (min-width: 900px) {
		article {
			padding-top: 3.25rem;
		}
		article:has(> .hero) {
			padding-top: 2.5rem;
		}
	}
	@media (min-width: 1180px) {
		.inline-toc {
			display: none;
		}
		.layout {
			display: grid;
			grid-template-columns: 13rem minmax(0, 42rem) 13rem;
			justify-content: space-between;
		}
		.toc {
			display: block;
			position: sticky;
			top: var(--header-h);
			align-self: start;
			max-height: calc(100dvh - var(--header-h));
			padding-block: 3.75rem 2rem;
			overflow-y: auto;
			scrollbar-width: none;
		}
		.toc a {
			display: block;
			padding-block: 0.25rem;
			font-size: 0.875rem;
			line-height: 1.35;
			color: var(--hint);
			transition: color 0.15s;
		}
		.toc a:hover,
		.toc a[aria-current] {
			color: var(--ink);
		}
	}
	@media print {
		.progress,
		.inline-toc,
		.tools,
		footer {
			display: none;
		}
	}
</style>
