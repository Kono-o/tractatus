<script lang="ts">
	import QuoteIcon from '@lucide/svelte/icons/quote';
	import { auth } from '$lib/api/auth.svelte';
	import { coverUrl, resizeCover } from '$lib/api/books';
	import { listEssays, listFollows, listLists, myBookmarks, searchEssays, searchLogs, searchReaders } from '$lib/api/queries';
	import type { AuthorRef, Ref } from '$lib/api/schema';
	import { rpc } from '$lib/api/supabase';
	import { errorMessage } from '$lib/api/errors';
	import { count, readTime } from '$lib/format';
	import { turned } from '$lib/motion';
	import { bookRef, essayRef, keyOf, listRef, logRef, readerRef, refFromLink, type Quotable } from '$lib/refs';
	import { diary } from '$lib/stores/diary.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import Avatar from './Avatar.svelte';
	import BookLine from './BookLine.svelte';
	import BookPicker from './BookPicker.svelte';
	import Note from './Note.svelte';
	import PassagePicker from './PassagePicker.svelte';
	import SearchField from './SearchField.svelte';
	import Sheet from './Sheet.svelte';
	import Skeleton from './Skeleton.svelte';
	import Stars from './Stars.svelte';

	/**
	 * Finds something to put into a comment, a message or an essay. `about` is what the page is about, whose words
	 * can be quoted at once; `quoting` goes straight to choosing a passage of something already found.
	 */
	let { onpick, onclose, about = null, quoting = null, title = 'Attach' }: { onpick: (ref: Ref) => void; onclose: () => void; about?: Ref | null; quoting?: Ref | null; title?: string } = $props();
	/** One of those listed, of which only a passage is wanted. */
	let part = $state.raw<Quotable | null>(null);

	const quotable = (ref: Ref | null): Quotable | null => (ref && !ref.gone && (ref.kind === 'essay' || ref.kind === 'log') ? ref : null);
	const source = $derived(part ?? quotable(quoting ?? about));
	const TABS = $derived([...(about ? (['passage'] as const) : []), 'books', 'essays', 'reviews', 'lists', 'readers'] as const);
	const LABELS = $derived({ passage: about?.kind === 'log' ? 'This review' : 'This essay', books: 'Books', essays: 'Essays', reviews: 'Reviews', lists: 'Lists', readers: 'Readers' });
	let chosen = $state<'passage' | 'books' | 'essays' | 'reviews' | 'lists' | 'readers' | null>(null);
	const tab = $derived(chosen ?? (about ? 'passage' : 'books'));

	const me = $derived<AuthorRef | null>(auth.profile);
	const own = $derived([...diary.reading, ...diary.items.slice(0, 8), ...shelf.items.map((b) => ({ bookId: b.bookId, title: b.title, bookAuthor: b.bookAuthor, coverUrl: coverUrl(b.coverI, 'M') }))].filter((b, i, all) => all.findIndex((o) => o.bookId === b.bookId) === i).slice(0, 12));
	$effect(() => void diary.need(auth.userId));

	let query = $state('');
	const typed = $derived(query.trim());
	let found = $state.raw<{ for: string; refs: Ref[] } | null>(null);
	let error = $state('');
	/** Before anything is typed: what is theirs, and what they saved. */
	async function suggest(kind: typeof tab): Promise<Ref[]> {
		if (!me) return [];
		if (kind === 'essays') {
			const [mine, saved] = await Promise.all([listEssays(rpc, me.username, { limit: 10 }), myBookmarks({ limit: 10 })]);
			return [...mine.items.map((e) => essayRef(e, me!)), ...saved.items.flatMap((e) => (e.kind === 'essay' ? [essayRef(e, e.author)] : []))];
		}
		if (kind === 'reviews') return diary.items.filter((l) => l.rating || l.review).slice(0, 20).map((l) => logRef(l, me!));
		if (kind === 'lists') return (await listLists(rpc, me.username)).filter((l) => l.isPublic).map(listRef);
		if (kind === 'readers') return (await listFollows(rpc, me.username, 'following', { limit: 30 })).items.map((p) => readerRef(p));
		return [];
	}
	async function look(kind: typeof tab, words: string): Promise<Ref[]> {
		if (/^https?:\/\//.test(words)) {
			const ref = await refFromLink(words);
			return ref ? [ref] : [];
		}
		if (kind === 'readers') return (await searchReaders(rpc, words.replace(/^@/, ''), 20)).map((p) => readerRef(p));
		if (kind === 'essays') return (await searchEssays(rpc, words, 20)).map((e) => essayRef(e, e.author));
		if (kind === 'reviews') return (await searchLogs(rpc, words, 20)).map((l) => logRef(l, l.author));
		return (await suggest(kind)).filter((l) => 'title' in l && l.title.toLowerCase().includes(words.toLowerCase()));
	}
	$effect(() => {
		const [kind, words, ready] = [tab, typed.length > 1 ? typed : '', kindReady()];
		if (kind === 'books' || kind === 'passage' || quoting || !ready) return;
		let current = true;
		error = '';
		const key = `${kind}/${words}`;
		const timer = setTimeout(() => (words ? look(kind, words) : suggest(kind)).then((refs) => current && (found = { for: key, refs }), (e) => current && (error = errorMessage(e))), words ? 250 : 0);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});
	const kindReady = () => tab !== 'reviews' || diary.status === 'ready' || diary.status === 'failed';
	const shown = $derived(found?.for.startsWith(`${tab}/`) ? found : null);
	const late = $derived(!shown || shown.for !== `${tab}/${typed.length > 1 ? typed : ''}`);
	const EMPTY = { essays: 'You have not published an essay yet. Search for one by anybody.', reviews: 'You have not reviewed a book yet. Search for a review by anybody.', lists: 'You have no public lists yet.', readers: 'You do not follow anybody yet. Search by username.' };
	const HINTS = { essays: 'Title, words in it, or a link', reviews: 'Book, words in the review, or a link', lists: 'Name of a list, or a link', readers: 'Username' };

	function pick(ref: Ref) {
		onpick(ref);
		onclose();
	}
</script>

{#if (quoting || part) && source}
	<Sheet title="Quote a passage" wide {onclose}><PassagePicker of={source} onpick={(quote) => pick({ ...source, quote })} /></Sheet>
{:else}
	<Sheet {title} wide {onclose}>
		<div class="tabs" role="tablist" aria-label="What to attach">
			{#each TABS as id (id)}<button type="button" role="tab" aria-selected={tab === id} onclick={() => ((chosen = id), (query = ''))}>{LABELS[id]}</button>{/each}
		</div>
		<div class="under" {@attach turned(() => TABS.indexOf(tab as never))}>
			{#if tab === 'passage' && source}<PassagePicker of={source} onpick={(quote) => pick({ ...source, quote })} />
			{:else if tab === 'books'}<BookPicker suggested={own} suggestedLabel="Yours" onpick={(book) => pick(bookRef(book))} />
			{:else}
				<SearchField small bind:value={query} label={tab === 'lists' ? 'Your lists' : `Search ${tab}`} placeholder={HINTS[tab as 'lists']} busy={late && typed.length > 1} />
				<Note of={error} top="0.75rem" />
				{#if shown}
					<ul class={{ stale: late }}>
						{#each shown.refs as ref (keyOf(ref))}
							{#if !ref.gone && ref.kind !== 'link'}
								<li>
									<button type="button" class="it" onclick={() => pick(ref)}>
										{#if ref.kind === 'reader'}<span class="reader"><Avatar of={ref.author} size={36} /><b>@{ref.author.username}</b></span>
										{:else if ref.kind === 'comment'}<span class="essay"><b>{ref.body}</b><small>Comment by @{ref.author.username} on {ref.title}</small></span>
										{:else if ref.kind === 'book'}<BookLine title={ref.title} note={ref.bookAuthor ?? ''} cover={resizeCover(ref.coverUrl, 'S')} />
										{:else if ref.kind === 'essay'}<span class="essay"><b>{ref.title || 'Untitled'}</b><small>@{ref.author.username}, {readTime(ref.wordCount)}</small></span>
										{:else}
											<BookLine title={ref.title} note="@{ref.author.username}{ref.kind === 'list' ? `, ${count(ref.bookCount, 'book')}` : ''}" cover={resizeCover(ref.coverUrl, 'S')}>
												{#snippet end()}{#if ref.kind === 'log' && ref.rating}<Stars value={ref.rating} size={11} />{/if}{/snippet}
											</BookLine>
										{/if}
									</button>
									{#if ref.kind === 'essay' || (ref.kind === 'log' && ref.review)}<button type="button" class="iconbtn" aria-label="Quote a passage of {ref.title}" title="Quote a passage" onclick={() => (part = ref)}><QuoteIcon size={16} /></button>{/if}
								</li>
							{/if}
						{:else}<li class="none">{typed.length > 1 ? 'Nothing found.' : EMPTY[tab as 'lists']}</li>{/each}
					</ul>
				{:else if !error}<Skeleton kind="people" rows={5} />{/if}
			{/if}
		</div>
	</Sheet>
{/if}

<style>
	.tabs {
		margin-bottom: 0.625rem;
	}
	.under {
		min-height: min(24rem, 54dvh);
	}
	ul {
		margin-top: 0.5rem;
	}
	li {
		display: flex;
		align-items: center;
		margin-inline: -0.625rem;
	}
	.it {
		flex: 1;
		min-width: 0;
		padding: 0.5625rem 0.625rem;
		border-radius: var(--radius);
		text-align: left;
		transition: background-color 0.15s;
	}
	.reader {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.reader b {
		font: 540 0.9375rem/1.3 var(--ui);
	}
	.it:is(:hover, :focus-visible) {
		outline: none;
		background: var(--surf);
	}
	.essay b {
		display: block;
		font: 430 1.0625rem/1.25 var(--title);
		letter-spacing: -0.012em;
	}
	small {
		font: 400 0.8125rem/1.5 var(--ui);
		color: var(--hint);
	}
	.none {
		padding: 1rem 0.625rem;
		color: var(--hint);
	}
	.stale {
		opacity: 0.55;
	}
</style>
