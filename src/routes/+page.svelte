<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import { page } from '$app/state';
	import { getFeed } from '$lib/api/queries';
	import { publicRpc } from '$lib/api/rpc';
	import { auth } from '$lib/api/auth.svelte';
	import { coverUrl } from '$lib/api/books';
	import { pager } from '$lib/feed.svelte';
	import { turned } from '$lib/motion';
	import { bookHref } from '$lib/links';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import { social } from '$lib/stores/social.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import FollowingFeed from '$lib/components/FollowingFeed.svelte';
	import EssayRow from '$lib/components/EssayRow.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import ReadingCard from '$lib/components/ReadingCard.svelte';
	import ReviewRow from '$lib/components/ReviewRow.svelte';
	import Invite from '$lib/components/year/Invite.svelte';
	import Tags from '$lib/components/Tags.svelte';

	/** Beside the feed there is room for this; a phone need not make it at all. */
	const wide = new MediaQuery('min-width: 900px', true);
	let { data: loaded } = $props();
	const data = $derived(loaded.view.value);

	const feed = pager(
		() => loaded.view, 'feed',
		(cursor) => getFeed(publicRpc(fetch), { kind: 'essay', limit: 15, cursor })
	);
	const following = $derived(page.url.searchParams.get('feed') === 'following');

	$effect(() => void diary.need(auth.userId));

	function onlySignedIn(event: MouseEvent) {
		if (!dialogs.requireSignIn(auth.signedIn, 'Sign in to follow readers and see what they publish.')) event.preventDefault();
	}
</script>

<Meta title="Tractatus" description="A quiet place to publish essays and keep a record of the books you read." />

<div class="shell layout">
	<h1 class="sr-only">Feed</h1>
	<div>
	<nav class="tabs" aria-label="Whose writing">
		<a href="/" aria-current={following ? undefined : 'page'} data-sveltekit-noscroll>Everyone</a>
		<a href="/?feed=following" aria-current={following ? 'page' : undefined} data-sveltekit-noscroll onclick={onlySignedIn}>Following</a>
	</nav>
	<div {@attach turned(() => Number(following))}>
	{#if !following}<Invite />{/if}
	{#if diary.reading.length && !following}<div class="now"><ReadingCard log={diary.reading[0]} /></div>{/if}
	{#if following}
		<FollowingFeed />
	{:else}
	<div class="rows">
		{#each feed.items as item, i (item.id)}
			{#if item.kind === 'essay' && !social.blocks(item.author.userId)}<EssayRow essay={item} author={item.author} featured={i === 0} />{/if}
		{:else}
			<Empty title="Nothing published yet" body="The first essay could be yours."><a class="btn btn--primary" href="/write/new"><PenLine size={15} />Write</a></Empty>
		{/each}
		<LoadMore more={feed.more} load={feed.load} />
	</div>
	{/if}
	</div>
	</div>

	{#if wide.current}<aside aria-label="Reading">
		{#if auth.ready && !auth.signedIn}
			<section class="join">
				<h2>Write. Read. Keep a record.</h2>
				<p>Publish essays, log the books you finish, and keep a shelf of what comes next.</p>
				<button type="button" class="btn btn--primary" onclick={() => (dialogs.signIn = { reason: '' })}>Sign in or join</button>
			</section>
		{/if}
		{#if diary.reading.length}
			<section>
				<h2 class="section-title">Reading now <a href="/diary">Your diary</a></h2>
				<div class="reading">{#each diary.reading.slice(0, 3) as log (log.id)}<ReadingCard {log} />{/each}</div>
			</section>
		{/if}
		{#if shelf.items.length}
			<section>
				<h2 class="section-title">Up next <a href="/shelf">Your shelf</a></h2>
				<div class="covers">
					{#each shelf.items.slice(0, 4) as item (item.id)}
						<a href={bookHref(item.bookId)} aria-label={item.title}><Cover src={coverUrl(item.coverI, 'M')} title={item.title} /></a>
					{/each}
				</div>
			</section>
		{/if}
		{#if data.tags.length}
			<section>
				<h2 class="section-title">Topics</h2>
				<Tags tags={data.tags} />
			</section>
		{/if}
		{#if data.reviews.length}
			<section>
				<h2 class="section-title">Recently read <a href="/books#reviews">All reviews</a></h2>
				<div class="rail-rows">
					{#each data.reviews as item (item.id)}
						{#if item.kind === 'log' && !social.blocks(item.author.userId)}<ReviewRow log={item} author={item.author} compact />{/if}
					{/each}
				</div>
			</section>
		{/if}
	</aside>{/if}
</div>

<style>
	aside {
		display: none;
	}
	.tabs {
		margin-top: 0.125rem;
	}
	@media (min-width: 900px) {
		.now {
			display: none;
		}
		.tabs {
			margin-top: 1rem;
		}
		.layout {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 20rem;
			gap: clamp(3rem, 6vw, 5.5rem);
			align-items: start;
		}
		aside {
			position: sticky;
			top: var(--header-h);
			display: grid;
			gap: 2rem;
			max-height: calc(100dvh - var(--header-h));
			padding: 1.5rem 0 3rem;
			overflow-y: auto;
			scrollbar-width: none;
			mask-image: linear-gradient(#000 calc(100% - 3rem), transparent);
		}
	}
	.join h2 {
		font-size: 1.75rem;
		font-weight: 390;
		line-height: 1.1;
		letter-spacing: -0.025em;
	}
	.join p {
		margin: 0.625rem 0 1.25rem;
		color: var(--muted);
	}
	.covers {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.75rem;
	}
	.reading {
		display: grid;
		gap: 0.75rem;
	}
	.now {
		padding-block: 0.5rem 0.25rem;
	}
</style>
