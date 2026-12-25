<script lang="ts">
	import { onMount, type Component } from 'svelte';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import Clock from '@lucide/svelte/icons/clock';
	import FileText from '@lucide/svelte/icons/file-text';
	import Hash from '@lucide/svelte/icons/hash';
	import LibraryBig from '@lucide/svelte/icons/library-big';
	import List from '@lucide/svelte/icons/list';
	import ListPlus from '@lucide/svelte/icons/list-plus';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import Search from '@lucide/svelte/icons/search';
	import Settings from '@lucide/svelte/icons/settings';
	import Star from '@lucide/svelte/icons/star';
	import SunMoon from '@lucide/svelte/icons/sun-moon';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { coverUrl, fold } from '$lib/api/books';
	import { searchEssays, searchReaders } from '$lib/api/queries';
	import { publicRpc } from '$lib/api/rpc';
	import type { Authored, EssayCard, ReaderHit } from '$lib/api/schema';
	import { arrows } from '$lib/arrows';
	import { bookLookup } from '$lib/book-lookup.svelte';
	import { bookHref, essayHref, profileHref, searchHref, tagHref } from '$lib/links';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { recent } from '$lib/stores/recent.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import Avatar from './Avatar.svelte';
	import BookLine from './BookLine.svelte';

	/** Jump to a book, an essay, a reader or a page, or start something, without leaving the keyboard. */
	const lookup = bookLookup(5);
	const text = $derived(lookup.query.trim());
	const words = $derived(fold(text));
	const close = () => (dialogs.search = false);

	onMount(() => recent.load());
	$effect(() => void diary.need(auth.userId));

	interface Command {
		label: string;
		icon: Component<any>;
		also?: string;
		href?: string;
		run?: () => void;
	}
	const COMMANDS: Command[] = [
		{ label: 'Log a book', icon: Star, also: 'rate review add', run: () => dialogs.pickAndLog(auth.signedIn) },
		{ label: 'Start reading', icon: BookOpen, also: 'current', run: () => dialogs.pickAndLog(auth.signedIn, true) },
		{ label: 'Write an essay', icon: PenLine, also: 'new draft', href: '/write/new' },
		{ label: 'Make a list', icon: ListPlus, also: 'new', href: '/lists/new' },
		{ label: 'Your diary', icon: CalendarDays, also: 'goal stats', href: '/diary' },
		{ label: 'Your shelf', icon: LibraryBig, also: 'want to read', href: '/shelf' },
		{ label: 'Your lists', icon: List, also: 'collections', href: '/lists' },
		{ label: 'Your essays', icon: FileText, also: 'drafts', href: '/write' },
		{ label: 'Saved essays', icon: Bookmark, also: 'bookmarks', href: '/saved' },
		{ label: 'Settings', icon: Settings, also: 'account password import export goodreads', href: '/settings' },
		{ label: 'Switch theme', icon: SunMoon, also: 'dark light', run: () => theme.toggle() }
	];
	const matches = (haystack: string) => {
		const names = ` ${fold(haystack)}`;
		return words.split(' ').every((w) => names.includes(` ${w}`));
	};
	const commands = $derived(text ? COMMANDS.filter((c) => matches(`${c.label} ${c.also}`)).slice(0, 3) : COMMANDS);

	/** Books already in the diary or on the shelf need no network. */
	const own = $derived.by(() => {
		if (words.length < 2) return [];
		const seen = new Set<string>();
		return [
			...diary.items.map((l) => ({ id: l.bookId, title: l.title, author: l.bookAuthor, cover: l.coverUrl, note: l.endDate ? (l.rating ? `${l.rating} ★` : 'Read') : 'Reading' })),
			...shelf.items.map((b) => ({ id: b.bookId, title: b.title, author: b.bookAuthor, cover: coverUrl(b.coverI, 'S'), note: 'On your shelf' }))
		]
			.filter((b) => matches(`${b.title} ${b.author ?? ''}`) && !seen.has(b.id) && seen.add(b.id))
			.slice(0, 4);
	});
	const found = $derived(lookup.items.filter((b) => !own.some((o) => o.id === b.olid)));

	let people = $state.raw<ReaderHit[]>([]);
	let essays = $state.raw<Authored<EssayCard>[]>([]);
	$effect(() => {
		const query = text;
		if (query.length < 2) {
			people = essays = [];
			return;
		}
		let current = true;
		const timer = setTimeout(() => {
			const call = publicRpc(fetch);
			// Extras: the full search page reports its own failures.
			searchEssays(call, query, 4).then((r) => current && (essays = r)).catch(() => {});
			searchReaders(call, query.replace(/^@/, ''), 3).then((r) => current && (people = r)).catch(() => {});
		}, 250);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});

	function go(href: string, remember = false) {
		if (remember) recent.add(text);
		close();
		void goto(href);
	}

	function mount(dialog: HTMLDialogElement) {
		dialog.showModal();
		const { overflow } = document.documentElement.style;
		document.documentElement.style.overflow = 'hidden';
		const unregister = dialogs.register(close);
		return () => {
			unregister();
			document.documentElement.style.overflow = overflow;
			dialog.close();
		};
	}
</script>

{#snippet item(label: string, Icon: Component<any>, run: () => void)}
	<button type="button" class="item" data-item onclick={run}><Icon size={16} /><span>{label}</span></button>
{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
	{@attach mount}
	{@attach arrows}
	aria-label="Quick search"
	oncancel={(e) => {
		e.preventDefault();
		close();
	}}
	onclick={(e) => e.target === e.currentTarget && close()}
>
	<div class="panel">
		<div class="box">
			<Search size={18} />
			<!-- svelte-ignore a11y_autofocus -->
			<input type="search" autofocus placeholder="Books, essays, readers, or something to do" aria-label="Search everything" autocomplete="off" autocorrect="off" spellcheck="false" bind:value={lookup.query} onkeydown={(e) => {
				// The browser would spend the first press on emptying the box.
				if (e.key !== 'Escape' || e.isComposing) return;
				e.preventDefault();
				close();
			}} />
			{#if lookup.busy}<LoaderCircle class="spin" size={16} />{/if}
			<button class="close" type="button" aria-label="Close search" onclick={close}><kbd>esc</kbd></button>
		</div>
		<div class="results">
			{#if text}
				{#if text.startsWith('#') && text.length > 1}{@render item(`Essays about ${text}`, Hash, () => go(tagHref(text.slice(1))))}{/if}
				{@render item(`Search for “${text}”`, Search, () => go(searchHref(text), true))}
			{:else if recent.items.length}
				<h2>Recent <button type="button" onclick={recent.clear}>Clear</button></h2>
				{#each recent.items.slice(0, 4) as query (query)}{@render item(query, Clock, () => go(searchHref(query)))}{/each}
			{/if}
			{#if own.length}
				<h2>Yours</h2>
				{#each own as book (book.id)}
					<button type="button" class="item book" data-item onclick={() => go(bookHref(book.id))}>
						<BookLine title={book.title} note={book.author} cover={book.cover}>{#snippet end()}<small>{book.note}</small>{/snippet}</BookLine>
					</button>
				{/each}
			{/if}
			{#if found.length}
				<h2>Books</h2>
				{#each found as book (book.olid)}
					<button type="button" class="item book" data-item onclick={() => go(bookHref(book.olid), true)}>
						<BookLine title={book.title} note={[book.author, book.year].filter(Boolean).join(' · ')} cover={coverUrl(book.coverI, 'S')} />
					</button>
				{/each}
			{/if}
			{#if essays.length}
				<h2>Essays</h2>
				{#each essays as essay (essay.id)}
					<button type="button" class="item" data-item onclick={() => go(essayHref(essay.author.username, essay.slug), true)}><FileText size={16} /><span>{essay.title}</span><small>{essay.author.username}</small></button>
				{/each}
			{/if}
			{#if people.length}
				<h2>Readers</h2>
				{#each people as person (person.userId)}
					<button type="button" class="item" data-item onclick={() => go(profileHref(person.username), true)}><Avatar of={person} size={20} /><span>{person.username}</span></button>
				{/each}
			{/if}
			{#if commands.length}
				<h2>{text ? 'Do' : 'Go to'}</h2>
				{#each commands as { label, icon, href, run } (label)}
					{@render item(label, icon, () => {
						if (href) return go(href);
						close();
						run?.();
					})}
				{/each}
			{/if}
		</div>
		<p class="keys" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> to move <kbd>↵</kbd> to open <kbd>/</kbd> to come back</p>
	</div>
</dialog>

<style>
	dialog {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		padding: calc(var(--safe-top) + clamp(0.5rem, 11vh, 7rem)) 1rem 1rem;
		background: none;
		color: var(--ink);
	}
	dialog::backdrop {
		background: var(--veil);
	}
	.panel {
		display: flex;
		flex-direction: column;
		width: 100%;
		max-width: 36rem;
		max-height: min(34rem, 100%);
		margin-inline: auto;
		overflow: hidden;
		border: 1px solid var(--rule);
		border-radius: 12px;
		background: var(--bg);
		box-shadow: var(--shadow);
		animation: pop 0.18s var(--ease);
	}
	.box {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.75rem;
		height: 3.25rem;
		padding-inline: 1rem;
		border-bottom: 1px solid var(--rule);
		color: var(--hint);
	}
	.box > :global(svg) {
		flex: none;
	}
	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		font-size: 1rem;
		color: var(--ink);
		outline: none;
		appearance: none;
	}
	input::-webkit-search-cancel-button {
		display: none;
	}
	kbd {
		padding: 0.125rem 0.3125rem;
		border: 1px solid var(--rule);
		border-radius: 4px;
		font: 0.625rem/1.3 var(--mono);
		color: var(--hint);
	}
	.close { min-height: 2.5rem; min-width: 2.5rem; }
	.close:hover { color: var(--ink); }
	.results {
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 0.375rem;
	}
	h2 {
		display: flex;
		justify-content: space-between;
		padding: 0.75rem 0.625rem 0.25rem;
		font: 500 0.6875rem/1.4 var(--ui);
		letter-spacing: 0;
		color: var(--hint);
	}
	h2 button:hover {
		color: var(--ink);
	}
	.item {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		min-height: 2.25rem;
		padding: 0.25rem 0.625rem;
		border-radius: 6px;
		text-align: left;
	}
	.item > :global(svg) {
		flex: none;
		color: var(--hint);
	}
	.item > span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.item:is(:hover, :focus),
	.results:not(:has(.item:focus)) .item:first-child {
		outline: none;
		background: var(--surf);
	}
	.book {
		padding-block: 0.375rem;
	}
	small {
		flex: none;
		margin-left: auto;
		font-size: 0.75rem;
		color: var(--hint);
	}
	.keys {
		display: none;
		flex: none;
		align-items: center;
		gap: 0.25rem;
		padding: 0.5rem 1rem;
		border-top: 1px solid var(--rule);
		font-size: 0.6875rem;
		color: var(--hint);
	}
	.keys kbd:nth-of-type(n + 3) {
		margin-left: 0.75rem;
	}
	@media (pointer: fine) {
		.keys {
			display: flex;
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(-6px);
		}
	}
</style>
