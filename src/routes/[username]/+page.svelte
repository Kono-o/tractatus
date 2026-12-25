<script lang="ts">
	import LibraryNav from '$lib/components/LibraryNav.svelte';
	import LogMarks from '$lib/components/LogMarks.svelte';
	import GoalDial from '$lib/components/GoalDial.svelte';
	import RatingFan from '$lib/components/RatingFan.svelte';
	import Link2 from '@lucide/svelte/icons/link-2';
	import Settings from '@lucide/svelte/icons/settings';
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { listEssays, listLists, listLogs } from '$lib/api/queries';
	import { publicRpc } from '$lib/api/rpc';
	import { pager } from '$lib/feed.svelte';
	import { count, monthYear, shortDate } from '$lib/format';
	import { bookHref, profileHref, reviewHref, essayHref } from '$lib/links';
	import { resizeCover } from '$lib/api/books';
	import { errorMessage } from '$lib/api/errors';
	import { social } from '$lib/stores/social.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { share } from '$lib/share';
	import Avatar from '$lib/components/Avatar.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import EssayRow from '$lib/components/EssayRow.svelte';
	import FollowButton from '$lib/components/FollowButton.svelte';
	import FollowList from '$lib/components/FollowList.svelte';
	import ListCard from '$lib/components/ListCard.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import PersonMenu from '$lib/components/PersonMenu.svelte';
	import ReviewRow from '$lib/components/ReviewRow.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';
	import { resource } from '$lib/resource.svelte';

	let { data } = $props();
	const profile = $derived(data.profile);
	const mine = $derived(auth.userId === profile.userId);
	const essays = pager(
		() => data.essays,
		(cursor) => listEssays(publicRpc(fetch), profile.username, { limit: 20, cursor })
	);
	const logs = pager(
		() => data.logs,
		(cursor) => listLogs(publicRpc(fetch), profile.username, { limit: 30, cursor })
	);
	const tab = $derived(page.url.searchParams.get('tab') ?? 'overview');
	const lists = resource(
		() => (tab === 'lists' ? profile.username : null),
		() => listLists(publicRpc(fetch), profile.username)
	);
	/** The page is cached for a moment; the answer to a follow is newer. */
	let counted = $state.raw<{ of: unknown; n: number } | null>(null);
	const followers = $derived(counted?.of === data.profile ? counted.n : profile.followerCount);
	const base = $derived(profileHref(profile.username));
	/** Your own books are better looked after in the diary. */
	const books = $derived(mine ? '/diary' : `${base}?tab=books`);
	const reviews = $derived(logs.items.filter((l) => l.review?.trim()).slice(0, 3));
</script>

<Meta
	title="@{profile.username}"
	feed="{base}/feed.xml"
	schema={{ '@type': 'ProfilePage', mainEntity: { '@type': 'Person', name: profile.username, ...(profile.bio ? { description: profile.bio } : {}), url: base } }}
	description={profile.bio || `${count(profile.essayCount, 'essay')} and ${count(profile.logCount, 'book')} by ${profile.username} on Tractatus.`}
	image="/api/og/{profile.username}?v={profile.essayCount}-{profile.logCount}"
	imageAlt="{profile.username} on Tractatus"
	type="profile"
/>

<div class="shell library-page">
	{#if mine}<LibraryNav />{/if}
	<header>
		<Avatar of={profile} size={88} eager />
		<div class="who">
			<h1>{profile.username}</h1>
			<p>Since {monthYear(profile.joinedAt)}</p>
			<p class="follows">
				<a href="{base}?tab=followers" data-sveltekit-noscroll>{count(followers, 'follower')}</a>
				<a href="{base}?tab=following" data-sveltekit-noscroll>{profile.followingCount} following</a>
			</p>
		{#if profile.bio || profile.link}
			<div class="bio">
				{#if profile.bio}<p>{profile.bio}</p>{/if}
				{#if profile.link}<a class="link" href={profile.link} target="_blank" rel="noopener noreferrer nofollow ugc">{profile.link.replace(/^https:\/\/(www\.)?|\/$/g, '')}</a>{/if}
			</div>
		{/if}
		</div>
		<dl>
			<div><dt>Books</dt><dd><a href={books} data-sveltekit-noscroll={!mine}>{profile.logCount}</a></dd></div>
			<div><dt>This year</dt><dd>{profile.finishedThisYear}</dd></div>
			<div><dt>Essays</dt><dd><a href="{base}?tab=essays" data-sveltekit-noscroll>{profile.essayCount}</a></dd></div>
			<div><dt>On shelf</dt><dd>{#if mine}<a href="/shelf">{profile.shelfCount}</a>{:else}{profile.shelfCount}{/if}</dd></div>
		</dl>
		<div class="actions">
			<FollowButton person={profile} onchange={(n) => (counted = { of: data.profile, n })} />
			<button type="button" class="btn" onclick={() => share(base, `@${profile.username}`)}><Link2 size={15} />Share</button>
			{#if mine}<a class="btn" href="/settings"><Settings size={15} />Edit</a>{/if}
			<PersonMenu person={profile} kind="profile" id={profile.userId} what="@{profile.username}" />
		</div>
	</header>

	<section>
	{#if social.blocks(profile.userId)}
		<Empty title="You blocked @{profile.username}" body="Their essays and reviews are hidden from you.">
			<button type="button" class="btn" onclick={() => social.setBlock(profile, false).catch((e) => toasts.error(errorMessage(e)))}>Unblock</button>
		</Empty>
	{:else}
		<!-- Your own overview already sits under the library's tabs. -->
		{#if !mine || tab !== 'overview'}<nav class="tabs" aria-label="{profile.username}'s work">
			<a href={base} aria-current={tab === 'overview' ? 'page' : undefined} data-sveltekit-noscroll data-sveltekit-replacestate>Overview</a>
			<a href="{base}?tab=essays" aria-current={tab === 'essays' ? 'page' : undefined} data-sveltekit-noscroll data-sveltekit-replacestate>Essays</a>
			<a href="{base}?tab=books" aria-current={tab === 'books' ? 'page' : undefined} data-sveltekit-noscroll data-sveltekit-replacestate>Books</a>
			{#if profile.listCount || mine}<a href="{base}?tab=lists" aria-current={tab === 'lists' ? 'page' : undefined} data-sveltekit-noscroll data-sveltekit-replacestate>Lists</a>{/if}
		</nav>{/if}
		{#if tab === 'followers' || tab === 'following'}
			{#key `${profile.userId}/${tab}`}<FollowList {profile} kind={tab} {mine} />{/key}
		{:else if tab === 'lists'}
			{#if lists.error}<LoadError message={lists.error} retry={lists.reload} />
			{:else if !lists.data}<Skeleton rows={3} />
			{:else}
				<div class="lists">
					{#each lists.data as list (list.id)}<ListCard {list} byline={false} />
					{:else}<Empty title="No lists yet" body={mine ? 'Gather books that belong together.' : undefined}>{#if mine}<a class="btn" href="/lists/new">Make a list</a>{/if}</Empty>{/each}
				</div>
			{/if}
		{:else if tab === 'overview'}
			<div class={['overview', { mine }]}>
				<div>
					{#if profile.favorites.length}
						<h2 class="section-title">Favourite books</h2>
						<ul class="favorites">
							{#each profile.favorites as book (book.bookId)}
								<li><a href={bookHref(book.bookId)} aria-label={book.title} title={book.title}><Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} author={book.bookAuthor} eager /></a></li>
							{/each}
						</ul>
					{/if}
					{#if logs.items.length}
						<h2 class="section-title">Recent activity <a href={books}>All books</a></h2>
						<ul class="favorites" aria-label="Recent activity">
							{#each logs.items.slice(0, 4) as log (log.id)}
								<li>
									<a href={reviewHref(profile.username, log.bookId)} title={log.title}>
										<Cover src={resizeCover(log.coverUrl, 'M')} title={log.title} author={log.bookAuthor} />
										<span class="sr-only">{log.title}</span>
										<LogMarks {log} compact />
									</a>
								</li>
							{/each}
						</ul>
					{:else if !profile.favorites.length && !essays.items.length}
						<Empty title="No activity yet" body={mine ? 'Log a book or publish an essay to get started.' : undefined}>
							{#if mine}<a class="btn" href="/search">Find a book</a>{/if}
						</Empty>
					{/if}
					{#if !logs.items.length && !profile.favorites.length && essays.items.length}
						<h2 class="section-title">Latest essay</h2>
						<EssayRow essay={essays.items[0]} author={profile} byline={false} />
					{/if}
					{#if reviews.length}
						<h2 class="section-title">Recent reviews</h2>
						<div class="rows">{#each reviews as log (log.id)}<ReviewRow {log} author={profile} byline={false} />{/each}</div>
					{/if}
				</div>
				<aside>
					{#if profile.ratings > 2}
						<h2 class="section-title">Ratings</h2>
						<div class="fan"><RatingFan stats={{ average: profile.averageRating, ratings: profile.ratings, distribution: profile.distribution }} /></div>
					{/if}
					{#if profile.goal}
						<h2 class="section-title">{new Date().getFullYear()} reading goal</h2>
						<div class="goal"><GoalDial done={profile.finishedThisYear} goal={profile.goal} />
							<p><strong>{profile.finishedThisYear} of {profile.goal}</strong>{profile.finishedThisYear >= profile.goal ? 'books, goal met' : 'books this year'}</p>
						</div>
					{/if}
					{#if essays.items.length}
						<h2 class="section-title">Essays <a href="{base}?tab=essays">All essays</a></h2>
						{#each essays.items.slice(0, 4) as essay (essay.id)}
							<a class="essay" href={essayHref(profile.username, essay.slug)}>
								<time datetime={essay.publishedAt}>{shortDate(essay.publishedAt)}</time>
								{essay.title || 'Untitled'}
							</a>
						{/each}
					{/if}
				</aside>
			</div>
		{:else if tab === 'books'}
			<div class="rows">
				{#each logs.items as log (log.id)}
					<ReviewRow {log} author={profile} byline={false} />
				{:else}
					<Empty title="No books logged yet" body={mine ? 'Finish something? Search for it and say what you thought.' : undefined}>
						{#if mine}<a class="btn" href="/search">Find a book</a>{/if}
					</Empty>
				{/each}
			</div>
			<LoadMore more={logs.more} load={logs.load} />
		{:else}
			<div class="rows">
				{#each essays.items as essay (essay.id)}
					<EssayRow {essay} author={profile} byline={false} />
				{:else}
					<Empty title="Nothing published yet" body={mine ? 'Drafts stay with you until you publish them.' : undefined}>
						{#if mine}<a class="btn" href="/write">Your drafts</a>{/if}
					</Empty>
				{/each}
			</div>
			<LoadMore more={essays.more} load={essays.load} />
		{/if}
	{/if}
	</section>
</div>

<style>
	header {
		display: grid;
		justify-items: center;
		text-align: center;
		align-items: center;
		gap: 0.875rem;
		padding-block: 1.375rem 0;
	}
	h1 { font-size: 1.75rem; line-height: 1.2; overflow-wrap: anywhere; }
	.who { min-width: 0; }
	.who > p, dt, time { font: 400 0.75rem var(--ui); color: var(--hint); }
	.who .follows { display: flex; justify-content: center; gap: 1rem; margin-top: 0.5rem; color: var(--muted); }
	.follows a:hover, .essay:hover { text-decoration: underline; text-underline-offset: 0.2em; }
	.bio { margin-top: 0.625rem; color: var(--muted); overflow-wrap: anywhere; }
	.bio p { white-space: pre-line; font: 400 1rem/1.45 var(--ss); }
	.bio a { font-size: 0.8125rem; }
	.actions { display: flex; align-items: center; gap: 0.5rem; }
	dl {
		order: 1;
		width: 100%;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		border-block: 1px solid var(--rule);
		padding-block: 0.75rem;
	}
	dl div { display: flex; flex-direction: column-reverse; text-align: center; }
	dl div + div { border-left: 1px solid var(--rule); }
	dt { font-size: 0.6875rem; }
	dd, strong { font: 400 1.375rem/1.25 var(--dm); color: var(--ink); }
	.tabs { justify-content: space-between; gap: 0.5rem; }
	.overview { display: grid; grid-template-columns: minmax(0, 1fr); }
	.section-title { margin-top: 1.375rem; align-items: center; min-height: 1.875rem; }
	.section-title a { position: relative; }
	.section-title a::after { content: ''; position: absolute; inset: -0.8rem 0; }
	.favorites { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(0.5rem, 1.6vw, 1rem); padding-top: 0.875rem; }
	.favorites a { display: grid; gap: 0.5rem; }
	.goal { display: flex; align-items: center; gap: 1rem; padding-top: 1rem; font-size: 0.8125rem; color: var(--hint); }
	.fan { padding-top: 1.25rem; }
	dl div { position: relative; }
	dd a::after { content: ''; position: absolute; inset: -0.75rem 0; }
	dl div:has(a):hover dt { color: var(--ink); }
	strong { display: block; }
	.essay { display: grid; gap: 0.25rem; padding-block: 0.875rem; font: 400 1.125rem/1.25 var(--dm); border-bottom: 1px solid var(--rule); overflow-wrap: anywhere; }
	.lists { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr)); gap: 2rem; padding-top: 1.5rem; }
	.lists > :global(.empty) { grid-column: 1 / -1; }
	@media (min-width: 900px) {
		header { grid-template-columns: auto minmax(0, 1fr) 21rem; text-align: left; justify-items: start; gap: 0.75rem 1.5rem; padding-block: 2rem 1.25rem; }
		.who .follows { justify-content: start; }
		dl { order: 0; border: 0; }
		dd { font-size: 1.75rem; }
		.actions { grid-column: 2 / -1; }
		.tabs { justify-content: start; gap: 2rem; border-top: 1px solid var(--rule); }
		.overview { grid-template-columns: minmax(0, 2.2fr) minmax(0, 1fr); gap: 3rem; }
		.section-title { margin-top: 2rem; }
		.overview.mine { border-top: 1px solid var(--rule); }
	}
</style>
