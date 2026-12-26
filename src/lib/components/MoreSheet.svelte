<script lang="ts">
	import Ban from '@lucide/svelte/icons/ban';
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import BookmarkCheck from '@lucide/svelte/icons/bookmark-check';
	import Download from '@lucide/svelte/icons/download';
	import Flag from '@lucide/svelte/icons/flag';
	import ListPlus from '@lucide/svelte/icons/list-plus';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import UserCheck from '@lucide/svelte/icons/user-check';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import type { Component } from 'svelte';
	import { goto } from '$app/navigation';
	import { coverIndex } from '$lib/api/books';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { getEssay } from '$lib/api/queries';
	import { rpc } from '$lib/api/supabase';
	import { saveFile } from '$lib/download';
	import { editHref } from '$lib/links';
	import { dialogs, type About } from '$lib/stores/dialogs.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import Eye from './Eye.svelte';
	import Sheet from './Sheet.svelte';

	/** What can be done with an essay or a review, besides reading it and sending it on. */
	let { about }: { about: About } = $props();
	const { author, item } = $derived(about);
	const mine = $derived(auth.userId === author.userId);
	const title = $derived(item.title || 'Untitled');
	const saved = $derived(social.saved(item.id));
	const follows = $derived(social.follows(author.userId));
	let fetching = $state(false);

	const close = () => (dialogs.more = null);
	/** Those who have no account are asked for one in its place. */
	function allowed(reason: string): boolean {
		if (auth.signedIn) return true;
		close();
		return dialogs.requireSignIn(false, reason);
	}
	/** One panel makes room for the next, which has to read what this one is about before it goes. */
	function then(next: () => void) {
		next();
		close();
	}

	function save() {
		if (!allowed('Sign in to save essays for later.')) return;
		buzz(saved ? 'tick' : 'tap');
		void social.setSaved(item.id, !saved);
	}
	async function download() {
		if (about.kind !== 'essay' || fetching) return;
		fetching = true;
		try {
			const [essay, { essayFile }, { fileName }] = await Promise.all([getEssay(rpc, author.username, about.item.slug), import('$lib/export'), import('$lib/editor/files')]);
			if (!essay) throw new Error('This essay is no longer here.');
			await saveFile(fileName(essay.title), essayFile(essay), 'text/markdown');
			close();
		} catch (e) {
			toasts.error(errorMessage(e));
		} finally {
			fetching = false;
		}
	}
	function follow() {
		if (!allowed(`Sign in to follow @${author.username}.`)) return;
		buzz(follows ? 'tick' : 'tap');
		void social.setFollow(author, !follows);
	}
	function want() {
		if (about.kind !== 'log' || !allowed('Sign in to keep a shelf of books to read.')) return;
		const { bookId, title, bookAuthor, coverUrl } = about.item;
		buzz('tap');
		void shelf.toggle({ bookId, title, bookAuthor, coverI: coverIndex(coverUrl), firstPublishYear: null });
	}
</script>

{#snippet row(Icon: Component, hue: string, label: string, run: () => void, more: { small?: string; on?: boolean; danger?: boolean } = {})}
	<button type="button" data-hue={hue} class={{ danger: more.danger }} aria-pressed={more.on} onclick={run}>
		<span class="tile"><Icon size={18} strokeWidth={1.75} /></span><span>{label}{#if more.small}<small>{more.small}</small>{/if}</span>
	</button>
{/snippet}

<Sheet {title} onclose={close}>
	<div class="choices">
		{#if about.kind === 'essay'}
			{@render row(saved ? BookmarkCheck : Bookmark, 'lilac', saved ? 'Saved' : 'Save for later', save, { on: saved, small: saved ? 'With your saved essays' : undefined })}
			<button type="button" data-hue="sky" disabled={fetching} onclick={download}>
				<span class="tile">{#if fetching}<Eye open={1} from={0} mood="reading" size={18} />{:else}<Download size={18} strokeWidth={1.75} />{/if}</span><span>Download<small>As a markdown file</small></span>
			</button>
			{#if mine}{@render row(Pencil, 'butter', 'Edit', () => then(() => void goto(editHref(item.id))))}{/if}
		{:else}
			{const log = $derived(about.item)}
			{const wanted = $derived(shelf.has(log.bookId))}
			{#if mine}{@render row(Pencil, 'butter', 'Edit your log', () => then(() => dialogs.editLog(log, log)))}
			{:else}
				{@render row(wanted ? BookmarkCheck : Bookmark, 'sage', wanted ? 'On your shelf' : 'Want to read', want, { on: wanted })}
				{@render row(Plus, 'butter', 'Log this book', () => allowed('Sign in to keep a record of what you read.') && then(() => dialogs.editLog(log)))}
			{/if}
			{@render row(ListPlus, 'sky', 'Add to a list', () => allowed('Sign in to make lists.') && then(() => (dialogs.lists = { bookId: log.bookId, title: log.title, bookAuthor: log.bookAuthor, coverUrl: log.coverUrl })))}
		{/if}
		{#if !mine}
			{@render row(follows ? UserCheck : UserPlus, 'rose', `${follows ? 'Following' : 'Follow'} @${author.username}`, follow, { on: follows })}
			{@render row(Flag, 'apricot', 'Report', () => allowed('Sign in to report something.') && then(() => (dialogs.report = { kind: about.kind, id: item.id, what: about.kind === 'essay' ? 'this essay' : 'this review' })))}
			{@render row(Ban, 'danger', `Block @${author.username}`, () => allowed('Sign in to block a reader.') && then(() => (dialogs.block = author)), { danger: true })}
		{/if}
	</div>
</Sheet>

<style>
	.choices {
		display: grid;
		gap: 0.125rem;
		margin-inline: -0.5rem;
	}
	button {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		min-height: 3.25rem;
		padding: 0.375rem 0.5rem;
		border-radius: 1rem;
		font: 500 1rem/1.25 var(--ui);
		text-align: left;
		transition: background-color 0.15s, scale 0.3s var(--spring);
	}
	button:active {
		scale: 0.98;
		background: var(--surf);
	}
	@media (hover: hover) {
		button:hover {
			background: var(--surf);
		}
		button:hover .tile {
			scale: 1.06;
			rotate: -4deg;
		}
	}
	small {
		display: block;
		font: 400 0.8125rem/1.35 var(--ui);
		color: var(--hint);
	}
	.tile {
		width: 2.5rem;
		height: 2.5rem;
	}
	/* What is on fills its tile. */
	[aria-pressed='true'] .tile {
		background: var(--hue);
		color: var(--bg);
	}
	.danger {
		color: var(--danger);
	}
	.danger .tile {
		background: var(--danger-bg);
		color: var(--danger);
	}
</style>
