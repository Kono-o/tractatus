<script lang="ts">
	import LogMarks from '$lib/components/LogMarks.svelte';
	import Shelf from '$lib/components/Shelf.svelte';
	import GoalLine from '$lib/components/GoalLine.svelte';
	import Ratings from '$lib/components/Ratings.svelte';
	import Share2 from '@lucide/svelte/icons/share-2';
	import MessagesSquare from '@lucide/svelte/icons/messages-square';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import ListPlus from '@lucide/svelte/icons/list-plus';
	import Search from '@lucide/svelte/icons/search';
	import Trophy from '@lucide/svelte/icons/trophy';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { listEssays, listLists, listLogs } from '$lib/api/queries';
	import { publicRpc } from '$lib/api/rpc';
	import { pager } from '$lib/feed.svelte';
	import { count, monthYear, shortDate, stamp } from '$lib/format';
	import { bookHref, profileHref, reviewHref, essayHref } from '$lib/links';
	import { resizeCover } from '$lib/api/books';
	import { errorMessage } from '$lib/api/errors';
	import { turned } from '$lib/motion';
	import { bathed } from '$lib/stores/light.svelte';
	import { chats } from '$lib/stores/chats.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { readyToShare, share, type Sharing } from '$lib/share';
	import Avatar from '$lib/components/Avatar.svelte';
	import Banner from '$lib/components/Banner.svelte';
	import Digits from '$lib/components/Digits.svelte';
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

	let { data: loaded } = $props();
	const data = $derived(loaded.view.value);
	const profile = $derived(data.profile);
	const mine = $derived(auth.userId === profile.userId);
	const essays = pager(
		() => loaded.view, 'essays',
		(cursor) => listEssays(publicRpc(fetch), profile.username, { limit: 20, cursor })
	);
	const logs = pager(
		() => loaded.view, 'logs',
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
	let writing = $state(false);
	async function write() {
		if (writing || !dialogs.requireSignIn(auth.signedIn, `Sign in to write to @${profile.username}.`)) return;
		writing = true;
		try {
			await goto(`/messages/${(await chats.start([profile.username])).id}`);
		} catch (e) {
			toasts.error(errorMessage(e));
		} finally {
			writing = false;
		}
	}
	const base = $derived(profileHref(profile.username));
	const sharing = (): Sharing => [base, `@${profile.username}`, profile.bio, profile.avatarUrl, profile.avatarSeed, profile.favorites];
	/** Your own books are better looked after in the diary. */
	const books = $derived(mine ? '/diary' : `${base}?tab=books`);
	const reviews = $derived(logs.items.filter((l) => l.review?.trim()).slice(0, 3));
</script>

<Meta
	title="@{profile.username}"
	feed="{base}/feed.xml"
	schema={{ '@type': 'ProfilePage', mainEntity: { '@type': 'Person', name: `@${profile.username}`, ...(profile.bio ? { description: profile.bio } : {}), url: base } }}
	description={profile.bio || `${count(profile.essayCount, 'essay')} and ${count(profile.logCount, 'book')} by @${profile.username} on Tractatus.`}
	image="/api/og/@{profile.username}?v={stamp(profile.essayCount, profile.logCount, profile.bio, profile.avatarUrl, profile.avatarSeed, profile.favorites)}"
	imageAlt="@{profile.username} on Tractatus"
	type="profile"
/>

<div class="shell library-page">
	<header>
		<div class="paper"><Banner of={profile} /></div>
		<div class="face" {@attach bathed}><Avatar of={profile} size={104} eager /></div>
		<div class="actions">
			<PersonMenu person={profile} kind="profile" id={profile.userId} what="@{profile.username}" onshare={() => share(...sharing())} />
			{#if mine}<button type="button" class="btn" onclick={() => share(...sharing())} {@attach readyToShare(sharing)} aria-label="Share"><Share2 size={15} /><span>Share</span></button>{/if}
			{#if mine}<a class="btn" href="/settings"><PenLine size={15} />Edit</a>{/if}
			{#if !mine && !social.blocks(profile.userId)}<button type="button" class="btn write" disabled={writing} onclick={write} aria-label="Message @{profile.username}"><MessagesSquare size={15} /><span>Message</span></button>{/if}
			<FollowButton person={profile} onchange={(n) => (counted = { of: data.profile, n })} />
		</div>
		<div class="who">
			<h1>@{profile.username}</h1>
		{#if profile.bio || profile.link}
			<div class="bio">
				{#if profile.bio}<p>{profile.bio}</p>{/if}
				{#if profile.link}<a class="link" href={profile.link} target="_blank" rel="noopener noreferrer nofollow ugc">{profile.link.replace(/^https:\/\/(www\.)?|\/$/g, '')}</a>{/if}
			</div>
		{/if}
			<p class="follows">
				<a href="{base}?tab=followers" data-sveltekit-noscroll><b>{followers}</b> {followers === 1 ? 'follower' : 'followers'}</a>
				<a href="{base}?tab=following" data-sveltekit-noscroll><b>{profile.followingCount}</b> following</a>
				<span>Since {monthYear(profile.joinedAt)}</span>
			</p>
		</div>
		<dl>
			<div><dt>Books</dt><dd><a href={books} data-sveltekit-noscroll={!mine}><Digits of={profile.logCount} /></a></dd></div>
			<div><dt>This year</dt><dd><Digits of={profile.finishedThisYear} /></dd></div>
			<div><dt>Essays</dt><dd><a href="{base}?tab=essays" data-sveltekit-noscroll><Digits of={profile.essayCount} /></a></dd></div>
			<div><dt>On shelf</dt><dd>{#if mine}<a href="/shelf"><Digits of={profile.shelfCount} /></a>{:else}<Digits of={profile.shelfCount} />{/if}</dd></div>
		</dl>
	</header>

	<section>
	{#if social.blocks(profile.userId)}
		<Empty title="You blocked @{profile.username}" body="Their essays and reviews are hidden from you.">
			<button type="button" class="btn" onclick={() => social.setBlock(profile, false).catch((e) => toasts.error(errorMessage(e)))}>Unblock</button>
		</Empty>
	{:else}
		<!-- Your own overview already sits under the library's tabs. -->
		{#if !mine || tab !== 'overview'}<nav class="tabs" aria-label="@{profile.username}'s work">
			<a href={base} aria-current={tab === 'overview' ? 'page' : undefined} data-sveltekit-noscroll data-sveltekit-replacestate>Overview</a>
			<a href="{base}?tab=essays" aria-current={tab === 'essays' ? 'page' : undefined} data-sveltekit-noscroll data-sveltekit-replacestate>Essays</a>
			<a href="{base}?tab=books" aria-current={tab === 'books' ? 'page' : undefined} data-sveltekit-noscroll data-sveltekit-replacestate>Books</a>
			{#if profile.listCount || mine}<a href="{base}?tab=lists" aria-current={tab === 'lists' ? 'page' : undefined} data-sveltekit-noscroll data-sveltekit-replacestate>Lists</a>{/if}
		</nav>{/if}
		<div {@attach turned(() => ['overview', 'essays', 'books', 'lists', 'followers', 'following'].indexOf(tab))}>
		{#if tab === 'followers' || tab === 'following'}
			{#key `${profile.userId}/${tab}`}<FollowList {profile} kind={tab} {mine} />{/key}
		{:else if tab === 'lists'}
			{#if lists.error}<LoadError message={lists.error} retry={lists.reload} />
			{:else if !lists.data}<Skeleton kind="lists" rows={3} />
			{:else}
				<div class="lists">
					{#each lists.data as list (list.id)}<ListCard {list} byline={false} />
					{:else}<Empty title="No lists yet" body={mine ? 'Gather books that belong together.' : undefined}>{#if mine}<a class="btn" href="/lists/new"><ListPlus size={15} />Make a list</a>{/if}</Empty>{/each}
				</div>
			{/if}
		{:else if tab === 'overview'}
			<div class={['overview', { mine }]}>
				<div>
					{#if profile.favorites.length}
						<h2 class="section-title">Favourite books</h2>
						<ul class="favorites">
							{#each profile.favorites as book, i (book.bookId)}
								<li class="arrive" style:--i={i * 2}><a href={bookHref(book.bookId)} aria-label={book.title} title={book.title}><Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} author={book.bookAuthor} eager /></a></li>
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
						{#if logs.items.length > 7}<div class="older"><Shelf books={logs.items.slice(4)} href={(log) => reviewHref(profile.username, log.bookId)} high={116} gap={18} lasts={900} /></div>{/if}
					{:else if !profile.favorites.length && !essays.items.length}
						<Empty title="No activity yet" body={mine ? 'Log a book or publish an essay to get started.' : undefined}>
							{#if mine}<a class="btn" href="/search"><Search size={15} />Find a book</a>{/if}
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
						<div class="figure"><Ratings stats={{ average: profile.averageRating, ratings: profile.ratings, distribution: profile.distribution }} /></div>
					{/if}
					{#if profile.goal}
						<h2 class="section-title">{new Date().getFullYear()} reading goal</h2>
						<div class="figure">
							<p><strong>{profile.finishedThisYear}</strong> of {count(profile.goal, 'book')}{#if profile.finishedThisYear >= profile.goal}, goal met <Trophy size={15} />{/if}</p>
							<GoalLine done={profile.finishedThisYear} goal={profile.goal} />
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
						{#if mine}<a class="btn" href="/search"><Search size={15} />Find a book</a>{/if}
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
						{#if mine}<a class="btn" href="/write"><PenLine size={15} />Your drafts</a>{/if}
					</Empty>
				{/each}
			</div>
			<LoadMore more={essays.more} load={essays.load} />
		{/if}
		</div>
	{/if}
	</section>
</div>

<style>
	.older {
		margin: 1.75rem 0.375rem 0;
	}
	header {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: 1.25rem;
		padding-top: 0.625rem;
	}
	.paper {
		grid-column: 1 / -1;
		height: clamp(5.75rem, 15vw, 10rem);
		border-radius: 1.25rem;
		overflow: hidden;
	}
	.face {
		position: relative;
		place-self: start;
		margin: -3.25rem 0 0 1.125rem;
		border-radius: 50%;
		box-shadow: 0 0 0 4px var(--bg), 0 8px 22px rgb(0 0 0 / 0.35);
		z-index: 1;
		transition: scale 0.5s var(--spring);
	}
	/* The light of the page catches its edge. */
	.face::before {
		content: '';
		position: absolute;
		inset: -8px;
		z-index: -2;
		border-radius: 50%;
		background: conic-gradient(var(--lit-2, transparent), var(--lit-3, transparent), var(--lit-4, transparent), var(--lit-2, transparent));
		filter: blur(16px);
		opacity: 0.35;
		pointer-events: none;
		animation: spin 14s linear infinite;
	}
	.face::after {
		content: '';
		position: absolute;
		inset: -4px;
		z-index: -1;
		border-radius: 50%;
		background: var(--bg);
	}
	.face:hover {
		scale: 1.04;
	}
	.figure :global(.lucide-trophy) {
		display: inline;
		vertical-align: -0.125em;
		color: var(--butter);
	}
	.actions {
		display: flex;
		align-items: center;
		justify-content: end;
		gap: 0.375rem;
		padding-top: 0.625rem;
	}
	.who {
		grid-column: 1 / -1;
		min-width: 0;
		margin-top: 0.5rem;
	}
	h1 {
		font-size: clamp(2.25rem, 1.8rem + 1.8vw, 3rem);
		font-weight: 380;
		line-height: 1.05;
		letter-spacing: -0.03em;
		overflow-wrap: anywhere;
	}
	.bio {
		max-width: 38rem;
		margin-top: 0.25rem;
		overflow-wrap: anywhere;
	}
	.bio p {
		white-space: pre-line;
		font: 400 1.125rem/1.42 var(--text);
		color: var(--muted);
	}
	.bio a {
		display: inline-block;
		margin-top: 0.25rem;
		font-size: 0.875rem;
	}
	.follows {
		display: flex;
		flex-wrap: wrap;
		gap: 0.125rem 1rem;
		margin-top: 0.5rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.follows b {
		font-weight: 560;
		color: var(--ink);
	}
	.follows a:hover {
		color: var(--ink);
	}
	/* Four figures, read as a line of type rather than a table. */
	dl {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		margin-block: 0.875rem 0.25rem;
	}
	dl div {
		position: relative;
		display: flex;
		flex-direction: column-reverse;
		justify-content: start;
	}
	dt {
		font-size: 0.8125rem;
		color: var(--hint);
		transition: color 0.2s;
	}
	dd,
	strong {
		font: 340 2rem/1.1 var(--title);
		letter-spacing: -0.035em;
		font-variant-numeric: lining-nums;
		color: var(--ink);
	}
	dd a::after {
		content: '';
		position: absolute;
		inset: -0.5rem 0;
	}
	dl div:has(a):hover dt {
		color: var(--ink);
	}
	.tabs {
		gap: clamp(1rem, 5vw, 2rem);
	}
	.overview {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}
	.section-title {
		margin-top: 1.5rem;
	}
	.section-title a {
		position: relative;
	}
	.section-title a::after {
		content: '';
		position: absolute;
		inset: -0.8rem 0;
	}
	.favorites {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: clamp(0.625rem, 1.6vw, 1.125rem);
	}
	.favorites a {
		display: grid;
		gap: 0.5rem;
	}
	.figure {
		display: grid;
		gap: 0.75rem;
		color: var(--hint);
	}
	.essay {
		display: grid;
		gap: 0.25rem;
		padding-block: 0.625rem;
		font: 430 1.1875rem/1.25 var(--title);
		letter-spacing: -0.014em;
		border-top: 1px solid;
		border-image: var(--hair);
		overflow-wrap: anywhere;
	}
	.section-title + .essay {
		border-top: 0;
		padding-top: 0.25rem;
	}
	.essay time {
		font: 400 0.8125rem var(--ui);
		letter-spacing: 0;
		color: var(--hint);
	}
	.essay:hover {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}
	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr));
		gap: 1.25rem 2rem;
		padding-top: 1rem;
	}
	.lists > :global(.empty) {
		grid-column: 1 / -1;
	}
	@media (max-width: 599px) {
		.actions .btn span {
			display: none;
		}
		.actions .btn:has(span) {
			flex: none;
			width: 2.75rem;
			padding: 0;
		}
		.face {
			margin-left: 0.75rem;
		}
	}
	@media (min-width: 900px) {
		header {
			grid-template-columns: auto minmax(0, 1fr) auto;
			column-gap: 1.5rem;
			padding-top: 1.75rem;
		}
		.face { margin-left: 1.75rem; }
		.who { grid-column: 1 / 3; }
		dl {
			grid-column: 3;
			align-self: end;
			grid-template-columns: repeat(4, auto);
			gap: 2.25rem;
			margin-block: 0;
		}
		.actions { grid-column: 2 / -1; }
		section { margin-top: 1rem; }
		.overview {
			grid-template-columns: minmax(0, 2.2fr) minmax(0, 1fr);
			gap: clamp(2.5rem, 5vw, 4rem);
		}
		.overview.mine .section-title:first-child { margin-top: 0.5rem; }
	}
</style>
