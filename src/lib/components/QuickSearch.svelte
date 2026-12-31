<script lang="ts">
	import { onMount, type Component } from 'svelte';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import ChartNoAxesColumn from '@lucide/svelte/icons/chart-no-axes-column';
	import Clock from '@lucide/svelte/icons/clock';
	import FileText from '@lucide/svelte/icons/file-text';
	import Hash from '@lucide/svelte/icons/hash';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import LibraryBig from '@lucide/svelte/icons/library-big';
	import List from '@lucide/svelte/icons/list';
	import ListPlus from '@lucide/svelte/icons/list-plus';
	import MessagesSquare from '@lucide/svelte/icons/messages-square';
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
	import { focus, leave } from '$lib/motion';
	import { bookLookup } from '$lib/book-lookup.svelte';
	import { bookHref, essayHref, profileHref, searchHref, tagHref } from '$lib/links';
	import { diary } from '$lib/stores/diary.svelte';
	import { modal } from '$lib/modal';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { recent } from '$lib/stores/recent.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import Avatar from './Avatar.svelte';
	import BookLine from './BookLine.svelte';
	import Eye from './Eye.svelte';
	import Finding from './Finding.svelte';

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
		hue?: string;
		also?: string;
		href?: string;
		run?: () => void;
	}
	const COMMANDS: Command[] = [
		{ label: 'Log a book', icon: Star, hue: 'aqua', also: 'rate review add', run: () => dialogs.pickAndLog(auth.signedIn) },
		{ label: 'Start reading', icon: BookOpen, hue: 'sky', also: 'current', run: () => dialogs.pickAndLog(auth.signedIn, true) },
		{ label: 'Write an essay', icon: PenLine, hue: 'lilac', also: 'new draft', href: '/write/new' },
		{ label: 'Make a list', icon: ListPlus, hue: 'indigo', also: 'new', href: '/lists/new' },
		{ label: 'Your diary', icon: CalendarDays, hue: 'aqua', also: 'goal', href: '/diary' },
		{ label: 'Stats', icon: ChartNoAxesColumn, hue: 'indigo', also: 'your year numbers time wrapped review', href: '/stats' },
		{ label: 'Your shelf', icon: LibraryBig, hue: 'sage', also: 'want to read', href: '/shelf' },
		{ label: 'Your lists', icon: List, hue: 'indigo', also: 'collections', href: '/lists' },
		{ label: 'Your essays', icon: FileText, hue: 'lilac', also: 'drafts', href: '/write' },
		{ label: 'Saved essays', icon: Bookmark, hue: 'lilac', also: 'bookmarks', href: '/saved' },
		{ label: 'Messages', icon: MessagesSquare, hue: 'sky', also: 'chat write group inbox', href: '/messages' },
		{ label: 'Settings', icon: Settings, also: 'account password import export goodreads', href: '/settings' },
		{ label: 'API keys', icon: KeyRound, hue: 'sage', also: 'developers token script', href: '/keys' },
		{ label: 'Switch theme', icon: SunMoon, also: 'dark light', run: () => theme.toggle() }
	];
	const matches = (haystack: string) => {
		if (!words) return false;
		const names = ` ${fold(haystack)}`;
		return words.split(' ').every((w) => names.includes(` ${w}`));
	};
	const commands = $derived(text ? COMMANDS.filter((c) => matches(`${c.label} ${c.also ?? ''}`)).slice(0, 3) : COMMANDS);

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
		people = essays = [];
		if (query.length < 2) return;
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
</script>

{#snippet item(label: string, Icon: Component<any>, run: () => void, hue?: string)}
	<button type="button" class="item" data-item data-hue={hue} onclick={run}><i class="tile"><Icon size={16} /></i><span>{label}</span></button>
{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
	{@attach modal(close)}
	{@attach arrows}
	aria-label="Quick search"
	oncancel={(e) => {
		e.preventDefault();
		close();
	}}
	onclick={(e) => e.target === e.currentTarget && close()}
>
	<div class="panel" out:leave|global>
		<div class="box">
			<Search size={18} />
			<!-- svelte-ignore a11y_autofocus -->
			<input type="search" autofocus placeholder="Search or jump to…" aria-label="Search everything" autocomplete="off" autocorrect="off" spellcheck="false" bind:value={lookup.query} onkeydown={(e) => {
				// The browser would spend the first press on emptying the box.
				if (e.key !== 'Escape' || e.isComposing) return;
				e.preventDefault();
				close();
			}} />
			{#if lookup.busy}<Eye open={1} from={0} mood="searching" size={18} />{/if}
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
			{#if lookup.busy}<div class="wait"><Finding began={lookup.began} rows={found.length ? 0 : 3} /></div>{/if}
			{#if found.length}
				<h2>Books</h2>
				{#each found as book, i (book.olid)}
					<button in:focus={{ duration: 420, delay: i * 40 }} type="button" class="item book" data-item onclick={() => go(bookHref(book.olid), true)}>
						<BookLine title={book.title} note={[book.author, book.year].filter(Boolean).join(', ')} cover={coverUrl(book.coverI, 'S')} />
					</button>
				{/each}
			{/if}
			{#if essays.length}
				<h2>Essays</h2>
				{#each essays as essay (essay.id)}
					<button type="button" class="item" data-item onclick={() => go(essayHref(essay.author.username, essay.slug), true)}><i class="tile" data-hue="lilac"><FileText size={16} /></i><span>{essay.title}</span><small>@{essay.author.username}</small></button>
				{/each}
			{/if}
			{#if people.length}
				<h2>Readers</h2>
				{#each people as person (person.userId)}
					<button type="button" class="item" data-item onclick={() => go(profileHref(person.username), true)}><Avatar of={person} size={32} /><span>@{person.username}</span></button>
				{/each}
			{/if}
			{#if commands.length}
				<h2>{text ? 'Do' : 'Go to'}</h2>
				<div class={{ two: !text }}>
				{#each commands as { label, icon, hue, href, run } (label)}
					{@render item(label, icon, () => {
						if (href) return go(href);
						close();
						run?.();
					}, hue)}
				{/each}
				</div>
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
		animation: fade-in 0.2s;
	}
	dialog:popover-open::backdrop {
		animation: fade-out 0.2s both;
	}
	.panel {
		display: flex;
		flex-direction: column;
		width: 100%;
		max-width: 38rem;
		max-height: min(34rem, 100%);
		margin-inline: auto;
		overflow: hidden;
		border: 1px solid var(--rule);
		border-radius: 1.5rem;
		background: var(--card);
		box-shadow: var(--shadow);
		animation: pop 0.32s var(--ease);
	}
	.box {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.75rem;
		height: 4rem;
		padding-inline: 1.25rem 0.75rem;
		border-bottom: 1px solid;
		border-image: var(--hair);
		color: var(--hint);
	}
	.box > :global(svg) {
		flex: none;
	}
	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		font: 400 1.25rem var(--title);
		letter-spacing: -0.01em;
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
	.wait {
		padding-inline: 0.75rem;
	}
	.results {
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 0.5rem;
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
	}
	h2 {
		display: flex;
		justify-content: space-between;
		padding: 0.75rem 0.625rem 0.25rem;
		font: 500 0.8125rem/1.4 var(--ui);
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
		min-height: 2.875rem;
		padding: 0.375rem 0.625rem 0.375rem 0.4375rem;
		border-radius: 0.875rem;
		transition: background-color 0.12s;
		text-align: left;
	}
	.item .tile {
		width: 2rem;
		height: 2rem;
		border-radius: 0.625rem;
	}
	.item:hover .tile {
		scale: 1.08;
		rotate: -4deg;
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
		border-top: 1px solid;
		border-image: var(--hair);
		font-size: 0.75rem;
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
			transform: translateY(-10px) scale(0.98);
		}
	}
</style>
