<script lang="ts">
	import { untrack } from 'svelte';
	import AtSign from '@lucide/svelte/icons/at-sign';
	import Heart from '@lucide/svelte/icons/heart';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import LibraryBig from '@lucide/svelte/icons/library-big';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import Pin from '@lucide/svelte/icons/pin';
	import Quote from '@lucide/svelte/icons/quote';
	import Reply from '@lucide/svelte/icons/reply';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import { auth } from '$lib/api/auth.svelte';
	import { markNoticesRead } from '$lib/api/mutations';
	import { myNotices } from '$lib/api/queries';
	import type { Notice, Page } from '$lib/api/schema';
	import { ago } from '$lib/format';
	import { profileHref } from '$lib/links';
	import { company, gather, noticeHref } from '$lib/notices';
	import { appendPage } from '$lib/pagination';
	import { whenViewed } from '$lib/viewed';
	import { resource } from '$lib/resource.svelte';
	import { push } from '$lib/stores/push.svelte';
	import { social } from '$lib/stores/social.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';

	const notices = resource<Page<Notice>>(() => auth.userId, () => myNotices(), 'notices/');

	// A background tab does not count as reading. Keep the dots on these rows until the next visit.
	let visible = $state(false);
	$effect(() => {
		const check = () => {
			visible = document.visibilityState === 'visible';
			if (visible) notices.reload();
		};
		visible = document.visibilityState === 'visible';
		document.addEventListener('visibilitychange', check);
		return () => document.removeEventListener('visibilitychange', check);
	});
	let revision = push.noticeRevision;
	$effect(() => {
		if (revision === push.noticeRevision) return;
		revision = push.noticeRevision;
		untrack(() => notices.reload());
	});
	const newest = $derived(notices.data?.items[0]);
	let list = $state<HTMLUListElement>();
	$effect(() => {
		const reader = auth.userId;
		const row = list?.firstElementChild;
		const notice = newest;
		const snapshot = push.noticeRevision;
		if (!reader || !row || !visible || !notice || notices.loading || notices.error) return;
		let active = true;
		let retry: ReturnType<typeof setTimeout>;
		const current = () => active && auth.userId === reader && push.noticeRevision === snapshot && newest === notice;
		let stop: () => void;
		const acknowledge = async () => {
			if (!current()) return;
			const unread = social.unread || !notice.read;
			if (unread) {
				const result = await markNoticesRead(notice.createdAt).catch(() => null);
				if (!current()) return;
				if (!result?.ok) {
					retry = setTimeout(() => {
						stop();
						if (current()) stop = whenViewed(row, acknowledge);
					}, 15_000);
					return;
				}
				void social.load(reader);
			}
			for (const kind of new Set(notices.data?.items.map((n) => n.kind))) void push.clear(`${kind}:*`);
		};
		stop = whenViewed(row, acknowledge);
		return () => {
			active = false;
			stop();
			clearTimeout(retry);
		};
	});

	async function more() {
		const page = notices.data;
		if (!page?.nextCursor) return;
		const next = await myNotices({ cursor: page.nextCursor });
		if (notices.data === page) notices.data = appendPage(page, next);
	}

	// There may be kinds one day that this version, on somebody's phone, knows nothing of.
	const news = $derived(gather((notices.data?.items ?? []).filter(({ kind }) => kind in SIGNS)));
	const mine = (n: Notice) => n.owner === auth.username;
	const what = (n: Notice) => (n.bookId ? `${mine(n) ? 'your' : `${n.owner}’s`} review of` : '');
	const PHRASES: Record<Notice['kind'], (n: Notice) => string> = {
		follow: () => 'started following you',
		like: (n) => `liked ${what(n)}`,
		comment: (n) => `commented on ${what(n)}`,
		reply: (n) => `replied to you on ${what(n)}`,
		publish: () => 'published',
		mention: (n) => (n.commentId ? `mentioned you in a comment on ${what(n)}` : 'mentioned you in'),
		cite: (n) => (n.commentId ? `quoted you in a comment on ${what(n)}` : 'linked to you in'),
		comment_like: (n) => `liked your comment on ${what(n)}`,
		pin: (n) => `pinned your comment on ${what(n)}`,
		year: () => ''
	};
	const SIGNS = {
		follow: { icon: UserPlus, hue: 'sage' },
		like: { icon: Heart, hue: 'heart' },
		comment: { icon: MessageCircle, hue: 'sky' },
		reply: { icon: Reply, hue: 'sky' },
		publish: { icon: PenLine, hue: 'lilac' },
		mention: { icon: AtSign, hue: 'aqua' },
		cite: { icon: Quote, hue: 'aqua' },
		comment_like: { icon: Heart, hue: 'heart' },
		pin: { icon: Pin, hue: 'lilac' },
		year: { icon: LibraryBig, hue: 'violet' }
	} as const;
</script>

<Meta title="Notifications" description="" noindex />

<SignInGate title="Notifications" reason="Sign in to see who follows you and what they said.">
	<div class="shell shell--narrow">
		<header class="pagehead"><h1>Notifications</h1></header>
		{#if notices.data}
			<ul class="rows" bind:this={list}>
				{#each news as n, i (n.id)}
					{const { icon: Icon, hue } = $derived(SIGNS[n.kind])}
					<li class={['arrive', { fresh: !n.read }]} style:--i={i} data-hue={hue}>
						<a class="face" href={profileHref(n.actor.username)} tabindex="-1" aria-hidden="true">{#if n.others.length}<span class="behind"><Avatar of={n.others[0]} size={40} /></span>{/if}<Avatar of={n.actor} size={40} /><i><Icon size={12} strokeWidth={2.25} fill={n.kind === 'like' || n.kind === 'comment_like' ? 'currentColor' : 'none'} /></i></a>
						<div>
							<p>
								{#if n.kind === 'year'}<a class="to" href={noticeHref(n)}><b>Your {n.title} is here</b><br />See what you read and wrote</a>
								{:else}<a class="to" href={noticeHref(n)}><b>@{n.actor.username}</b>{company(n)} {PHRASES[n.kind](n)}{#if n.title}{' '}<cite>{n.title}</cite>{/if}</a>{/if}
							</p>
							{#if n.body}<p class="body">{n.body}</p>{/if}
						</div>
						<time datetime={n.createdAt}>{ago(n.createdAt)}</time>
						{#if !n.read}<span class="sr-only">New</span>{/if}
					</li>
				{/each}
			</ul>
			{#if !notices.data.items.length}<Empty title="Nothing yet" body="Follows, likes, comments, mentions, and new essays from people you follow show up here." />{/if}
			<LoadMore more={notices.data.hasMore && !!notices.data.nextCursor} load={more} />
		{:else if notices.error}
			<LoadError message={notices.error} retry={notices.reload} />
		{:else}
			<Skeleton kind="people" rows={7} />
		{/if}
	</div>
</SignInGate>

<style>
	li {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.875rem;
		padding-block: 0.625rem;
		line-height: 1.4;
		color: var(--muted);
	}
	.face {
		position: relative;
		z-index: 1;
		align-self: start;
	}
	/* More than one: the next face looks out from behind the first. */
	.behind {
		position: absolute;
		inset: -0.3125rem -0.25rem auto auto;
		scale: 0.82;
		opacity: 0.6;
	}
	.face > :global(.avatar) {
		position: relative;
	}
	.behind + :global(.avatar) {
		box-shadow: 0 0 0 2px var(--bg);
	}
	.face i {
		position: absolute;
		right: -5px;
		bottom: -4px;
		display: grid;
		place-items: center;
		width: 1.375rem;
		height: 1.375rem;
		border-radius: 50%;
		background: var(--hue);
		color: var(--bg);
		box-shadow: 0 0 0 2.5px var(--bg);
	}
	/* News has a light on behind it, in the colour of what it is. */
	.fresh::before {
		content: '';
		position: absolute;
		inset: 0 0 0 -3rem;
		z-index: -1;
		background: radial-gradient(70% 50% at 4.375rem 50%, color-mix(in srgb, var(--hue) 19%, transparent), transparent);
		mask: linear-gradient(90deg, transparent, #000 4.375rem);
		animation: dim 5s ease-in-out calc(var(--i, 0) * 0.7s) infinite;
	}
	@media (prefers-reduced-motion: no-preference) {
		.fresh .face i {
			animation: stamp 0.55s var(--spring) backwards;
			animation-delay: calc(min(var(--i, 0), 10) * 60ms + 220ms);
		}
	}
	@keyframes stamp {
		from { scale: 0; rotate: -50deg; }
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
		font-weight: 560;
		color: var(--ink);
	}
	cite {
		font: 430 1.0625rem/1.3 var(--title);
		letter-spacing: -0.01em;
		color: var(--ink);
	}
	.body {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		margin-top: 0.25rem;
		font: 400 1rem/1.45 var(--text);
	}
	time {
		font-size: 0.8125rem;
		color: var(--hint);
		white-space: nowrap;
	}
	/* What is new is marked where the eye ends up: beside the time. */
	.fresh time::after {
		content: '';
		display: inline-block;
		width: 0.4375rem;
		height: 0.4375rem;
		margin-left: 0.5rem;
		border-radius: 50%;
		background: var(--heart);
		vertical-align: 0.0625rem;
	}
</style>
