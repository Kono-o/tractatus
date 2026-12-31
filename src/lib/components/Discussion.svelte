<script lang="ts">
	import { tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { prefersReducedMotion } from 'svelte/motion';
	import { page } from '$app/state';
	import Heart from '@lucide/svelte/icons/heart';
	import Share2 from '@lucide/svelte/icons/share-2';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import Pin from '@lucide/svelte/icons/pin';
	import PinOff from '@lucide/svelte/icons/pin-off';
	import Reply from '@lucide/svelte/icons/reply';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { addComment, deleteComment, setCommentLike, setCommentPin, setLike } from '$lib/api/mutations';
	import { getDiscussion } from '$lib/api/queries';
	import type { Comment, Discussion, Ref, Result } from '$lib/api/schema';
	import { ago, count } from '$lib/format';
	import { profileHref } from '$lib/links';
	import { asInput, commentRef, keyOf, laidOut, type Quotable } from '$lib/refs';
	import { resource } from '$lib/resource.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { swap, unfold } from '$lib/motion';
	import { buzz, spark } from '$lib/touch';
	import Avatar from './Avatar.svelte';
	import CommentBox from './CommentBox.svelte';
	import Confirm from './Confirm.svelte';
	import Note from './Note.svelte';
	import PersonMenu from './PersonMenu.svelte';
	import RefCard from './RefCard.svelte';
	import Said from './Said.svelte';

	/** Likes and comments under one essay or review. Fetched in the browser, so the page above stays cacheable. */
	let { about, onshare }: { about: Quotable; onshare: () => void } = $props();
	const { kind, id } = $derived(about);
	const owner = $derived(about.author.userId);

	// Signing in asks again: the answer includes your own like.
	const talk = resource<Discussion | null>(
		() => (auth.ready ? `${kind}/${id}/${auth.userId}` : null),
		() => getDiscussion(kind, id)
	);
	/** What is pinned comes first, in the order it was. The rest is told from the beginning. */
	const threads = $derived((talk.data?.comments ?? []).filter((c) => !c.parentId).sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || (a.pinned ? 0 : a.createdAt.localeCompare(b.createdAt))));
	const repliesTo = (parent: string) => (talk.data?.comments ?? []).filter((c) => c.parentId === parent);

	let section = $state<HTMLElement>();
	let box = $state<CommentBox>();
	/** Starts a comment on a passage that was chosen on the page. */
	export function quote(passage: string): void {
		if (dialogs.requireSignIn(auth.signedIn, 'Sign in to comment.')) box?.quote({ ...about, quote: passage });
	}
	/** Which thread has its answer box open, and whom it is addressed to. */
	let replying = $state<{ thread: string; to: string } | null>(null);
	let doomed = $state<Comment | null>(null);
	let liking = false;
	let heart = $state<HTMLElement>();
	/** Written on this visit. It is lit for a moment, so it can be seen where it went. */
	let sent = $state<string | null>(null);

	/** Everybody who said something here, and the author. */
	const near = $derived([about.author, ...(talk.data?.comments ?? []).flatMap((c) => c.author ?? [])].filter((p, i, all) => all.findIndex((o) => o.userId === p.userId) === i));

	// An address may lead to one comment. They are only here once they were fetched.
	let went = '';
	$effect(() => {
		const wanted = /^#comment-(.+)$/.exec(page.url.hash)?.[1];
		if (!wanted || wanted === went || !talk.data) return;
		went = wanted;
		void tick().then(() => {
			document.getElementById(`comment-${wanted}`)?.scrollIntoView({ block: 'center' });
			sent = wanted;
		});
	});

	const patch = (change: Partial<Discussion>) => talk.data && (talk.data = { ...talk.data, ...change });

	async function like() {
		if (!dialogs.requireSignIn(auth.signedIn, 'Sign in to like this.') || !talk.data || liking) return;
		const { liked, likeCount } = talk.data;
		liking = true;
		buzz(liked ? 'tick' : 'tap');
		if (!liked) spark(heart, 'hearts');
		patch({ liked: !liked, likeCount: Math.max(0, likeCount + (liked ? -1 : 1)) });
		try {
			const result = await setLike(kind, id, !liked);
			if (!result.ok) throw new Error(result.message);
			patch({ liked: result.liked, likeCount: result.likeCount });
		} catch (e) {
			patch({ liked, likeCount });
			toasts.error(errorMessage(e));
		} finally {
			liking = false;
		}
	}

	const change = (id: string, to: Partial<Comment>) => talk.data && patch({ comments: talk.data.comments.map((c) => (c.id === id ? { ...c, ...to } : c)) });
	const busy = new Set<string>();
	/** Does it at once, and puts it back as it was if that did not work. */
	async function touch(c: Comment, to: Partial<Comment>, ask: () => Promise<Result<Partial<Comment>>>) {
		if (busy.has(c.id)) return;
		busy.add(c.id);
		change(c.id, to);
		try {
			const result = await ask();
			if (!result.ok) throw new Error(result.message);
			const { liked, likeCount, hearted, pinned } = { ...c, ...to, ...result };
			change(c.id, { liked, likeCount, hearted, pinned });
		} catch (e) {
			change(c.id, c);
			toasts.error(errorMessage(e));
		} finally {
			busy.delete(c.id);
		}
	}
	function likeComment(c: Comment, on: Element) {
		if (!dialogs.requireSignIn(auth.signedIn, 'Sign in to like this.')) return;
		const liked = !c.liked;
		buzz(liked ? 'tap' : 'tick');
		if (liked) spark(on.querySelector('svg'), 'hearts');
		const mine = auth.userId === owner && c.author?.userId !== owner;
		void touch(c, { liked, likeCount: Math.max(0, (c.likeCount ?? 0) + (liked ? 1 : -1)), hearted: mine ? liked : c.hearted }, () => setCommentLike(c.id, liked));
	}
	function pin(c: Comment) {
		buzz('tap');
		void touch(c, { pinned: !c.pinned }, () => setCommentPin(c.id, !c.pinned));
	}

	async function send(body: string, refs: Ref[], parent: string | null = null) {
		const result = await addComment(kind, id, body, parent, refs.map(asInput));
		if (!result.ok) throw new Error(result.message);
		// A refresh can include the new comment before the POST finishes.
		if (talk.data && !talk.data.comments.some((comment) => comment.id === result.comment.id)) {
			patch({ comments: [...talk.data.comments, result.comment], commentCount: talk.data.commentCount + 1 });
		}
		sent = result.comment.id;
		buzz('tap');
	}

	async function remove() {
		const target = doomed!;
		const result = await deleteComment(target.id);
		if (!result.ok && result.error !== 'not_found') throw new Error(result.message);
		// Asking again is simpler than working out which placeholders went with it.
		talk.reload();
	}

	function reply(thread: Comment, to: string) {
		if (replying?.thread === thread.id && replying.to === to) {
			section?.querySelector<HTMLTextAreaElement>('.replies textarea')?.focus();
			return;
		}
		if (dialogs.requireSignIn(auth.signedIn, 'Sign in to reply.')) replying = { thread: thread.id, to };
	}
</script>

{#snippet pointing(things: Ref[])}
	{#if things.length}<div class="refs">{#each things as ref, i (i)}<RefCard of={ref} here={keyOf(ref) === keyOf(about)} />{/each}</div>{/if}
{/snippet}
{#snippet comment(c: Comment, thread: Comment)}
	<div class={['comment', { sent: c.id === sent }]} id="comment-{c.id}">
		{#if c.author}
			<a href={profileHref(c.author.username)} tabindex="-1" aria-hidden="true"><Avatar of={c.author} size={c === thread ? 36 : 28} /></a>
			<div>
				<p class="meta">
					<a href={profileHref(c.author.username)}>@{c.author.username}</a>
					{#if c.author.userId === owner}<b>Author</b>{/if}
					<time datetime={c.createdAt}>{ago(c.createdAt)}</time>
					{#if c.pinned}<span class="pinned"><Pin size={12} />Pinned</span>{/if}
				</p>
				{const { words, things } = $derived(laidOut(c.body ?? '', c.refs ?? []))}
				{@render pointing(things.filter((r) => r.kind !== 'link'))}
				{#if words}<p class="text"><Said text={words} /></p>{/if}
				{@render pointing(things.filter((r) => r.kind === 'link'))}
				<p class="acts">
					<button type="button" class={['like', { liked: c.liked }]} aria-pressed={c.liked ?? false} aria-label={`Like this comment${c.likeCount ? `, ${c.likeCount}` : ''}`} onclick={(e) => likeComment(c, e.currentTarget)}><Heart size={15} strokeWidth={2} fill={c.liked ? 'currentColor' : 'none'} />{#if c.likeCount}{#key c.likeCount}<span in:swap>{c.likeCount}</span>{/key}{/if}</button>
					{#if c.hearted}<span class="hearted" role="img" aria-label="Liked by @{about.author.username}" title="Liked by @{about.author.username}" in:swap><Avatar of={about.author} size={18} /><Heart size={11} fill="currentColor" strokeWidth={0} /></span>{/if}
					{#if talk.data?.canComment}<button type="button" onclick={() => reply(thread, c.author!.username)}><Reply size={13} />Reply</button>{/if}
					<button type="button" onclick={() => (dialogs.send = commentRef(c, about))}><Share2 size={13} />Share</button>
				</p>
			</div>
			{#snippet mine()}
				{#if auth.userId === owner && !c.parentId}<button type="button" onclick={() => pin(c)}>{#if c.pinned}<PinOff size={15} />Unpin{:else}<Pin size={15} />Pin to the top{/if}</button>{/if}
				<button type="button" class="danger" onclick={() => (doomed = c)}><Trash2 size={15} />Delete</button>
			{/snippet}
			<PersonMenu person={c.author} kind="comment" id={c.id} what="this comment" size={16} more={auth.userId === c.author.userId || auth.userId === owner ? mine : undefined} />
		{:else}
			<p class="gone">This comment was deleted.</p>
		{/if}
	</div>
{/snippet}

<section class="discussion" bind:this={section} aria-label="Likes and comments">
	<div class="bar">
		<button type="button" class={{ liked: talk.data?.liked }} aria-pressed={talk.data?.liked ?? false} aria-label="Like" disabled={!talk.data} onclick={like}>
			<span class="heart" bind:this={heart}><Heart size={19} strokeWidth={1.75} fill={talk.data?.liked ? 'var(--heart)' : 'none'} color={talk.data?.liked ? 'var(--heart)' : 'currentColor'} /></span>{#key talk.data?.likeCount}<span in:swap>{talk.data?.likeCount || ''}</span>{/key}
		</button>
		<button type="button" aria-label="Comments" onclick={() => section?.querySelector('textarea')?.focus()}>
			<MessageCircle size={19} strokeWidth={1.75} /><span>{talk.data?.commentCount || ''}</span>
		</button>
		<button type="button" class="share" aria-label="Share" onclick={onshare}><Share2 size={19} strokeWidth={1.75} /></button>
	</div>

	{#if talk.data}
		<h2 class="section-title">{talk.data.commentCount ? count(talk.data.commentCount, 'comment') : 'Comments'}</h2>
		{#if !talk.data.canComment}
			<p class="quiet">Comments are closed to you here.</p>
		{:else if auth.signedIn}
			<div class="new"><CommentBox bind:this={box} label="What did you think?" {about} {near} {send} /></div>
		{:else}
			<p class="quiet"><button type="button" class="link" onclick={() => (dialogs.signIn = { reason: 'Sign in to comment.' })}>Sign in</button> to say what you think.</p>
		{/if}
		{#each threads as thread (thread.id)}
			{const replies = $derived(repliesTo(thread.id))}
			<div class="thread" in:unfold animate:flip={{ duration: prefersReducedMotion.current ? 0 : 360 }}>
				{@render comment(thread, thread)}
				{#if replies.length || replying?.thread === thread.id}
					<div class="replies">
						{#each replies as r (r.id)}<div in:unfold>{@render comment(r, thread)}</div>{/each}
						{#if replying?.thread === thread.id}
							{#key replying}
								<CommentBox label="Reply to @{replying.to}" action="Reply" autofocus {about} {near} send={(body, refs) => send(body, refs, thread.id)} oncancel={() => (replying = null)} />
							{/key}
						{/if}
					</div>
				{/if}
			</div>
		{/each}
	{:else if talk.error}
		<Note of={talk.error}><button type="button" class="link" onclick={talk.reload}>Try again</button></Note>
	{/if}
</section>

{#if doomed}
	<Confirm title="Delete this comment?" body="It will be gone for everyone. Replies to it stay." action="Delete" onconfirm={remove} onclose={() => (doomed = null)} />
{/if}

<style>
	.bar {
		display: flex;
		gap: 0.375rem;
		margin-bottom: 1.125rem;
	}
	.bar button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 2.75rem;
		min-width: 2.75rem;
		padding-inline: 0.875rem;
		border-radius: 99px;
		background: var(--btn);
		font: 520 0.875rem var(--ui);
		font-variant-numeric: tabular-nums;
		color: var(--muted);
		transition: color 0.2s, background-color 0.2s, scale 0.2s var(--ease);
	}
	.bar button:hover:not(:disabled) {
		background: var(--btn-over);
		color: var(--ink);
	}
	.bar button:first-child:is(:hover:not(:disabled), .liked) {
		background: var(--heart-tint);
		color: var(--ink);
		.heart {
			color: var(--heart);
		}
	}
	.bar button:active {
		scale: 0.94;
	}
	.bar button span:empty {
		display: none;
	}
	.bar button :global(svg) {
		transition: scale 0.35s var(--spring), fill 0.2s;
	}
	.bar button:active :global(svg) {
		scale: 0.7;
	}
	.bar .liked :global(svg) {
		scale: 1.08;
	}
	.heart {
		display: grid;
	}
	/* It swells past its size and settles. */
	@media (prefers-reduced-motion: no-preference) {
		.liked .heart {
			animation: beat 0.5s var(--ease);
		}
	}
	@keyframes beat {
		from { scale: 0.5; }
		45% { scale: 1.3; }
	}
	.bar .share {
		margin-left: auto;
	}
	.new,
	.quiet {
		padding-block: 0.25rem 0.75rem;
	}
	.quiet {
		color: var(--hint);
	}
	.thread + .thread {
		border-top: 1px solid;
		border-image: var(--hair);
	}
	.comment {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: 0.875rem;
		padding-block: 0.75rem 0.5rem;
		border-radius: 1rem;
	}
	.comment:target {
		scroll-margin-top: 6rem;
	}
	.comment:is(:target, .sent) {
		animation: lit 2.4s ease-out;
	}
	@keyframes lit {
		0%, 40% { background: var(--aqua-tint); box-shadow: 0 0 0 0.75rem var(--aqua-tint); }
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.5rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.meta a {
		font-weight: 560;
		font-size: 0.875rem;
		color: var(--ink);
	}
	.meta a:hover {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}
	.meta b {
		padding: 0.0625rem 0.5rem;
		border-radius: 99px;
		background: var(--lilac-tint);
		font-size: 0.75rem;
		font-weight: 520;
		color: var(--lilac);
	}
	.text {
		margin-top: 0.1875rem;
		font: 400 1.0625rem/1.5 var(--text);
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.refs {
		display: grid;
		gap: 0.375rem;
		max-width: 30rem;
		margin-top: 0.375rem;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		margin-top: 0.25rem;
	}
	.acts button {
		display: inline-flex;
		align-items: center;
		gap: 0.3125rem;
		min-height: 1.75rem;
		font: 500 0.8125rem var(--ui);
		color: var(--hint);
		transition: color 0.2s;
	}
	.acts button:hover {
		color: var(--ink);
	}
	.like :global(svg) {
		transition: scale 0.35s var(--spring), fill 0.2s;
	}
	.like:active :global(svg) {
		scale: 0.7;
	}
	.acts .liked,
	.acts .liked:hover {
		color: var(--heart);
	}
	/* The author's own face, with a heart on it. */
	.hearted {
		position: relative;
		align-self: center;
		margin-right: 0.1875rem;
	}
	.hearted > :global(svg) {
		position: absolute;
		right: -0.3125rem;
		bottom: -0.1875rem;
		color: var(--heart);
		filter: drop-shadow(0 0 1px var(--bg)) drop-shadow(0 0 1px var(--bg));
	}
	.pinned {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
	}
	.gone {
		grid-column: 1 / -1;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.replies {
		margin-left: 1.0625rem;
		padding: 0 0 0.5rem 1.5rem;
		border-left: 1.5px solid;
		border-image: linear-gradient(var(--feed-rule), transparent) 1;
	}
	.replies .comment {
		padding-top: 0.375rem;
	}
	@media print {
		.discussion {
			display: none;
		}
	}
</style>
