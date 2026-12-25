<script lang="ts">
	import { untrack } from 'svelte';
	import { auth } from '$lib/api/auth.svelte';
	import { markNoticesRead } from '$lib/api/mutations';
	import { myNotices } from '$lib/api/queries';
	import type { Notice, Page } from '$lib/api/schema';
	import { ago } from '$lib/format';
	import { essayHref, profileHref, reviewHref } from '$lib/links';
	import { resource } from '$lib/resource.svelte';
	import { social } from '$lib/stores/social.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';

	const notices = resource<Page<Notice>>(() => auth.userId, () => myNotices());

	// Opening the page is reading it. The rows keep their mark until the next visit.
	$effect(() => {
		const newest = notices.data?.items[0];
		if (!newest) return;
		untrack(() => {
			if (!social.unread && newest.read) return;
			markNoticesRead(newest.createdAt)
				.then((result) => result.ok && (social.unread = 0))
				.catch(() => {});
		});
	});

	async function more() {
		const page = notices.data;
		if (!page?.nextCursor) return;
		const next = await myNotices({ cursor: page.nextCursor });
		notices.data = { ...next, items: [...page.items, ...next.items] };
	}

	const mine = (n: Notice) => n.owner === auth.username;
	const what = (n: Notice) => (n.bookId ? `${mine(n) ? 'your' : `${n.owner}’s`} review of` : '');
	const PHRASES: Record<Notice['kind'], (n: Notice) => string> = {
		follow: () => 'started following you',
		like: (n) => `liked ${what(n)}`,
		comment: (n) => `commented on ${what(n)}`,
		reply: (n) => `replied to you on ${what(n)}`,
		publish: () => 'published'
	};
	function href(n: Notice): string {
		if (n.kind === 'follow' || !n.owner) return profileHref(n.actor.username);
		return n.slug ? essayHref(n.owner, n.slug) : reviewHref(n.owner, n.bookId ?? '');
	}
</script>

<Meta title="Notifications" description="" noindex />

<SignInGate title="Notifications" reason="Sign in to see who follows you and what they said.">
	<div class="shell page">
		<header class="pagehead"><h1>Notifications</h1></header>
		{#if notices.data}
			<ul class="rows">
				{#each notices.data.items as n (n.id)}
					<li class={{ fresh: !n.read }}>
						<a class="face" href={profileHref(n.actor.username)} tabindex="-1" aria-hidden="true"><Avatar of={n.actor} size={34} /></a>
						<div>
							<p>
								<a class="to" href={href(n)}><b>{n.actor.username}</b> {PHRASES[n.kind](n)}{#if n.title}{' '}<cite>{n.title}</cite>{/if}</a>
							</p>
							{#if n.body}<p class="body">{n.body}</p>{/if}
						</div>
						<time datetime={n.createdAt}>{ago(n.createdAt)}</time>
						{#if !n.read}<span class="sr-only">New</span>{/if}
					</li>
				{/each}
			</ul>
			{#if !notices.data.items.length}<Empty title="Nothing yet" body="Follows, likes, comments, and new essays from people you follow show up here." />{/if}
			<LoadMore more={notices.data.hasMore} load={more} />
		{:else if notices.error}
			<LoadError message={notices.error} retry={notices.reload} />
		{:else}
			<Skeleton rows={6} />
		{/if}
	</div>
</SignInGate>

<style>
	.page {
		max-width: 48rem;
	}
	ul {
		border-top: 1px solid var(--rule);
	}
	li {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: 0.875rem;
		padding-block: 1rem;
		color: var(--muted);
	}
	.fresh::before {
		content: '';
		position: absolute;
		left: -0.75rem;
		top: 1.875rem;
		width: 0.375rem;
		height: 0.375rem;
		border-radius: 50%;
		background: var(--heart);
	}
	.face {
		position: relative;
		z-index: 1;
	}
	.to::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	li:hover cite {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}
	b {
		font-weight: 500;
		color: var(--ink);
	}
	cite {
		font: 400 0.9375rem/1.35 var(--dm);
		color: var(--ink);
	}
	.body {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		margin-top: 0.25rem;
		font: 400 0.875rem/1.55 var(--ss);
	}
	time {
		font-size: 0.75rem;
		line-height: 1.75;
		color: var(--hint);
		white-space: nowrap;
	}
</style>
