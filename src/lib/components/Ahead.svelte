<script lang="ts" module>
	/** What is known about a page from the link that leads to it. */
	export interface Hint {
		title?: string;
		author?: string;
		/** The cover that was pressed, which is already on this device. */
		cover?: string | null;
		/** Whose page it is: enough to draw their sheet. */
		seed?: string;
		picture?: string;
		/** The picture at the head of an essay, as it was seen on the way here. */
		art?: { url: string; at: string };
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { took, type Errand } from '$lib/pace';
	import Avatar from './Avatar.svelte';
	import Banner from './Banner.svelte';
	import Cover from './Cover.svelte';
	import Finding from './Finding.svelte';
	import Skeleton from './Skeleton.svelte';

	/** A page before it has been read: laid out as it will be, with whatever is known of it already in place. */
	let { route, params, hint }: { route: string | null; params: Record<string, string>; hint: Hint } = $props();

	const kind = $derived(
		route === '/book/[olid]' || route === '/[username]/book/[olid]' ? 'book'
		: route === '/[username]' ? 'person'
		: route === '/[username]/[slug]' ? 'essay'
		: route === '/author/[id]' ? 'author'
		: route === '/tag/[tag]' ? 'tag'
		: route === '/[username]/list/[slug]' ? 'list'
		: route === '/books' ? 'books'
		: route === '/search' ? 'search' : 'feed'
	);
	/** The two that wait for the catalogue learn from it how long that takes. */
	const errand: Errand | null = $derived(route === '/book/[olid]' ? 'book' : kind === 'search' && page.url.searchParams.get('q') && (page.url.searchParams.get('in') ?? 'books') === 'books' ? 'search' : null);
	onMount(() => {
		const [began, what] = [performance.now(), errand];
		return () => what && took(what, performance.now() - began);
	});
	const name = $derived((params.username ?? '').replace('@', ''));
</script>

<div class={['shell', kind, { review: route === '/[username]/book/[olid]' }]} aria-busy="true">
	{#if kind === 'book'}
		<div class="jacket cover">{#if hint.title}<Cover src={hint.cover ?? null} title={hint.title} author={hint.author} eager />{:else}<i class="art"></i>{/if}</div>
		<div class="head">
			{#if hint.title}<h1>{hint.title}</h1>{:else}<i class="big" style:width="80%"></i><i class="big" style:width="55%"></i>{/if}
			{#if hint.author}<p>{hint.author}</p>{:else}<i style:width="45%"></i>{/if}
			<i style:width="60%"></i>
		</div>
		{#if errand}<div class="wide"><Finding errand="book" rows={0} words="Opening it at Open Library" /></div>{/if}
		<div class="wide pair"><i class="pill"></i><i class="pill"></i></div>
		<div class="wide lines">{#each [96, 100, 92, 97, 64] as width, i (i)}<i style:width="{width}%"></i>{/each}</div>
		<div class="wide"><Skeleton kind="reviews" rows={2} /></div>
	{:else if kind === 'person'}
		<div class="paper">{#if hint.seed}<Banner of={{ avatarSeed: hint.seed, avatarUrl: hint.picture }} />{/if}</div>
		<div class="face">{#if hint.seed}<Avatar of={{ avatarSeed: hint.seed, avatarUrl: hint.picture }} size={104} eager />{/if}</div>
		<h1>@{name}</h1>
		<i style:width="14rem"></i>
		<div class="four">{#each { length: 4 }, i (i)}<span><i class="big"></i><i></i></span>{/each}</div>
		<Skeleton kind="covers" rows={4} />
	{:else if kind === 'essay'}
		{#if hint.art}<img class="hero" src={hint.art.url} style:object-position={hint.art.at} alt="" />{/if}
		{#if hint.title}<h1>{hint.title}</h1>{:else}<i class="big"></i><i class="big" style:width="60%"></i>{/if}
		<div class="byline">{#if hint.seed}<Avatar of={{ avatarSeed: hint.seed, avatarUrl: hint.picture }} size={40} eager />{:else}<i class="dot"></i>{/if}<span><b>@{name}</b><i style:width="8rem"></i></span></div>
		<div class="lines">{#each [98, 94, 100, 91, 97, 58] as width, i (i)}<i style:width="{width}%"></i>{/each}</div>
		<div class="lines">{#each [95, 100, 93, 72] as width, i (i)}<i style:width="{width}%"></i>{/each}</div>
	{:else if kind === 'search'}
		<i class="field"></i>{#if errand}<Finding rows={8} wide />{:else}<Skeleton kind="reviews" rows={5} />{/if}
	{:else if kind === 'books'}
		<header class="pagehead"><h1>Books</h1></header>
		<i class="field"></i><Skeleton kind="covers" rows={3} /><Skeleton kind="reviews" rows={3} />
	{:else if kind === 'feed'}
		<i class="pill" style:width="13rem"></i><Skeleton rows={5} />
	{:else}
		<header class="pagehead"><h1>{hint.title ?? (kind === 'tag' ? params.tag.replaceAll('-', ' ') : ' ')}</h1></header>
		<Skeleton kind={kind === 'tag' ? 'rows' : 'reviews'} rows={5} />
	{/if}
</div>

<style>
	.shell {
		padding-top: 0.75rem;
	}
	i {
		position: relative;
		overflow: hidden;
		display: block;
		height: 0.75rem;
		border-radius: 99px;
		background: var(--raised);
		opacity: 0.7;
	}
	/* A light passes over all of it, a line at a time. */
	i::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(100deg, transparent 20%, var(--feed-rule) 50%, transparent 80%);
		translate: -100% 0;
		animation: pass 1.9s cubic-bezier(0.4, 0, 0.3, 1) infinite;
	}
	@keyframes pass {
		60%, to { translate: 100% 0; }
	}
	.big { height: 1.75rem; margin-bottom: 0.5rem; }
	.pill { height: 2.75rem; }
	.field { height: 3rem; margin-block: 0.5rem 1.25rem; }
	.dot { width: 2.5rem; height: 2.5rem; border-radius: 50%; }
	.art { height: auto; aspect-ratio: 2 / 3; border-radius: 6px; }
	h1 {
		font-size: clamp(1.75rem, 1.1rem + 2.9vw, 3.25rem);
		font-weight: 380;
		line-height: 1.04;
		letter-spacing: -0.028em;
		overflow-wrap: anywhere;
	}
	.lines { display: grid; gap: 0.75rem; margin-block: 1.25rem; }
	.book {
		display: grid;
		grid-template-columns: 7.5rem minmax(0, 1fr);
		gap: 1.125rem 1.25rem;
		padding-block: 1.25rem;
	}
	.review {
		grid-template-columns: 6.5rem minmax(0, 1fr);
		gap: 1.125rem;
		padding-block: 1rem;
	}
	.head { display: grid; align-content: center; gap: 0.625rem; }
	.head p { color: var(--muted); }
	.wide { grid-column: 1 / -1; }
	.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
	.paper {
		height: clamp(5.75rem, 15vw, 10rem);
		overflow: hidden;
		border-radius: 1.25rem;
		background: var(--surf);
	}
	.face {
		position: relative;
		width: 6.5rem;
		height: 6.5rem;
		margin: -3.25rem 0 0.5rem 1.125rem;
		border-radius: 50%;
		background: var(--surf);
		box-shadow: 0 0 0 4px var(--bg);
	}
	.four { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; margin-block: 1.25rem 1.75rem; }
	.essay { max-width: calc(42rem + 2 * var(--pad)); padding-top: 1.5rem; }
	.essay h1 {
		font-size: clamp(2.375rem, 1.6rem + 3.4vw, 4rem);
		font-weight: 370;
		line-height: 1.02;
		letter-spacing: -0.032em;
		text-wrap: balance;
	}
	.hero {
		display: block;
		width: 100%;
		aspect-ratio: 2;
		margin: -0.75rem 0 2.25rem;
		border-radius: 1.5rem;
		object-fit: cover;
	}
	@media (max-width: 720px) {
		.hero {
			width: calc(100% + 2 * var(--pad));
			max-width: none;
			aspect-ratio: 16 / 9;
			margin: -2.5rem calc(-1 * var(--pad)) 1.125rem;
			border-radius: 0;
			mask-image: linear-gradient(transparent, #000 5rem 72%, transparent);
		}
	}
	.byline { display: flex; align-items: center; gap: 0.75rem; margin-block: 1rem 3.5rem; }
	.byline span { display: grid; gap: 0.375rem; }
	.byline b { font-weight: 520; }
	@media (min-width: 900px) {
		.book {
			grid-template-columns: 16rem minmax(0, 1fr);
			column-gap: clamp(3rem, 6vw, 5rem);
			max-width: 70rem;
			padding-block: 3.5rem;
		}
		.review {
			column-gap: 3.5rem;
			max-width: 66rem;
			padding-block: 2.25rem;
		}
		.wide { grid-column: 2; }
		.person, .author, .list { max-width: 68rem; }
		.essay { padding-top: 3.5rem; }
	}
</style>
