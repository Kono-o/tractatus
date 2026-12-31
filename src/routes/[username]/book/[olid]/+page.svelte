<script lang="ts">
	import Heart from '@lucide/svelte/icons/heart';
	import Pencil from '@lucide/svelte/icons/pencil';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import MessageSquareText from '@lucide/svelte/icons/message-square-text';
	import { auth } from '$lib/api/auth.svelte';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { coverIndex, resizeCover } from '$lib/api/books';
	import { longDate } from '$lib/format';
	import { bookHref, profileHref, reviewHref } from '$lib/links';
	import { focus } from '$lib/motion';
	import { logRef } from '$lib/refs';
	import { readyToShare, share, type Sharing } from '$lib/share';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Discussion from '$lib/components/Discussion.svelte';
	import PersonMenu from '$lib/components/PersonMenu.svelte';
	import Said from '$lib/components/Said.svelte';
	import QuoteBar from '$lib/components/QuoteBar.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import ShelfButton from '$lib/components/ShelfButton.svelte';
	import Stars from '$lib/components/Stars.svelte';

	let { data: loaded } = $props();
	const data = $derived(loaded.view.value);
	const log = $derived(data.log);
	const author = $derived(log.author);
	const mine = $derived(auth.userId === author.userId);

	let revealed = $state<string | null>(null);
	const hidden = $derived(Boolean(log.spoilers) && !mine && !prefs.spoilers && revealed !== log.id);
	const plain = $derived(log.spoilers ? '' : log.review);

	const sharing = (): Sharing => [reviewHref(author.username, log.bookId), `${log.title}, reviewed by @${author.username}`, log.updatedAt];
	const shareIt = () => share(...sharing());

	let talk = $state<Discussion>();
	let words = $state<HTMLElement>();
	const quotable = (node: HTMLElement) => ((words = node), () => (words = undefined));

	let seen = dialogs.logsRevision;
	$effect(() => {
		if (dialogs.logsRevision !== seen) {
			seen = dialogs.logsRevision;
			void loaded.view.refresh();
		}
	});
</script>

<Meta
	title="{log.title}, reviewed by @{author.username}"
	description={plain || `@${author.username} ${log.endDate ? 'read' : 'is reading'} ${log.title}${log.bookAuthor ? ` by ${log.bookAuthor}` : ''}.`}
	image="/api/og/@{author.username}/book/{log.bookId}?v={Date.parse(log.updatedAt)}"
	imageAlt="@{author.username}'s review of {log.title}"
	type="article"
	schema={{
		'@type': 'Review',
		itemReviewed: { '@type': 'Book', name: log.title, ...(log.bookAuthor ? { author: { '@type': 'Person', name: log.bookAuthor } } : {}) },
		...(log.rating ? { reviewRating: { '@type': 'Rating', ratingValue: log.rating, bestRating: 5, worstRating: 0.5 } } : {}),
		...(plain ? { reviewBody: plain } : {}),
		datePublished: log.createdAt,
		author: { '@type': 'Person', name: `@${author.username}`, url: profileHref(author.username) }
	}}
	publishedAt={log.createdAt}
	author="@{author.username}"
/>

<div class="shell layout">
	<a class="cover jacket" href={bookHref(log.bookId)} aria-label="About {log.title}"><Cover src={resizeCover(log.coverUrl, 'L')} title={log.title} author={log.bookAuthor} eager /></a>
	<div class="head">
		<a class="who" href={profileHref(author.username)}><Avatar of={author} size={32} eager />@{author.username}</a>
		<h1><a href={bookHref(log.bookId)}>{log.title}</a></h1>
		{#if log.bookAuthor}<p class="by">{log.bookAuthor}</p>{/if}
		<div class="marks">
			{#if log.rating}<Stars value={log.rating} size={20} />{/if}
			{#if log.liked}<Heart size={18} fill="var(--heart)" color="var(--heart)" aria-label="Loved it" />{/if}
			{#if log.reread}<span><RotateCcw size={13} />Reread</span>{/if}
		</div>
		<p class="when">{log.endDate ? `Finished ${longDate(log.endDate)}` : log.startDate ? `Reading since ${longDate(log.startDate)}` : 'Reading now'}{!log.endDate && log.page && log.pageCount ? `, page ${log.page} of ${log.pageCount}` : ''}</p>
	</div>
	<div class="body">
		{#if hidden && log.review}
			<div class="held"><p><EyeOff size={16} /><span>@{author.username} says this review gives things away.</span></p><button type="button" class="btn" onclick={() => (revealed = log.id)}><Eye size={15} />Show it</button></div>
		{:else if log.review}<p class="review" in:focus {@attach quotable}><Said text={log.review} /></p>{:else}<p class="none">No written review.</p>{/if}
		<div class="actions">
			{#if mine}<button type="button" class="btn" onclick={() => dialogs.editLog(log, log)}><Pencil size={15} />Edit</button>
			{:else}<ShelfButton book={{ bookId: log.bookId, title: log.title, bookAuthor: log.bookAuthor, coverI: coverIndex(log.coverUrl), firstPublishYear: null }} />{/if}
			<a class="btn btn--quiet" href={bookHref(log.bookId)}><MessageSquareText size={15} />All reviews</a>
			<PersonMenu person={author} kind="log" id={log.id} what="this review" />
		</div>
		<div class="after" {@attach readyToShare(sharing)}>{#key `${log.id}/${auth.userId}`}<Discussion bind:this={talk} about={logRef(log, author)} onshare={shareIt} />{/key}</div>
	</div>
</div>

<QuoteBar root={words} of={logRef(log, author)} oncomment={(quote) => talk?.quote(quote)} />

<style>
	.layout {
		display: grid;
		grid-template-columns: 6.5rem minmax(0, 1fr);
		gap: 1.125rem 1.125rem;
		max-width: 66rem;
		padding-block: 1rem;
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: 0.625rem;
		margin-bottom: 0.5rem;
		font-size: 0.9375rem;
		font-weight: 520;
	}
	h1 {
		font-size: clamp(1.75rem, 1.1rem + 2.9vw, 3.25rem);
		font-weight: 380;
		line-height: 1.04;
		letter-spacing: -0.028em;
	}
	.by,
	.when {
		font-size: 0.9375rem;
		color: var(--hint);
	}
	.by {
		margin-top: 0.25rem;
	}
	.marks {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin: 0.5rem 0 0.25rem;
	}
	.marks span {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.body {
		grid-column: 1 / -1;
	}
	.review {
		font: 400 1.1875rem/1.55 var(--text);
		white-space: pre-line;
	}
	.held {
		display: grid;
		justify-items: start;
		gap: 0.75rem;
		padding: 1rem 1.125rem;
		border-radius: 1.25rem;
		background: var(--violet-tint);
		color: var(--muted);
	}
	.held p {
		display: flex;
		gap: 0.5rem;
	}
	.held p :global(svg) {
		flex: none;
		margin-top: 0.25rem;
	}
	.none {
		color: var(--hint);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin-top: 1rem;
	}
	.actions .btn--quiet {
		padding-inline: 0.75rem;
	}
	.after {
		margin-top: 1.5rem;
	}
	@media (min-width: 900px) {
		.layout {
			grid-template-columns: 16rem minmax(0, 1fr);
			grid-template-rows: auto 1fr;
			gap: 1.75rem 3.5rem;
			padding-block: 2.25rem;
		}
		.cover {
			grid-row: 1 / 3;
			position: sticky;
			top: calc(var(--header-h) + 2.5rem);
			align-self: start;
		}
		.body {
			grid-column: 2;
			max-width: 38rem;
		}
	}
</style>
