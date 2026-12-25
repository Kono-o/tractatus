<script lang="ts">
	import LibraryNav from '$lib/components/LibraryNav.svelte';
	import Plus from '@lucide/svelte/icons/plus';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Dices from '@lucide/svelte/icons/dices';
	import Search from '@lucide/svelte/icons/search';
	import X from '@lucide/svelte/icons/x';
	import List from '@lucide/svelte/icons/list';
	import Menu from '$lib/components/Menu.svelte';
	import { auth } from '$lib/api/auth.svelte';
	import { coverUrl, fold } from '$lib/api/books';
	import type { ShelfItem } from '$lib/api/schema';
	import { count } from '$lib/format';
	import { bookHref } from '$lib/links';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';

	const SORTS = { added: 'Recently added', title: 'Title', author: 'Author', year: 'Oldest first' };
	let sort = $state<keyof typeof SORTS>('added');
	let filter = $state('');

	const books = $derived.by(() => {
		const wanted = fold(filter).split(' ');
		const list = shelf.items.filter((b) => {
			const names = fold(`${b.title} ${b.bookAuthor ?? ''}`);
			return wanted.every((w) => names.includes(w));
		});
		if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
		if (sort === 'author') list.sort((a, b) => (a.bookAuthor ?? '\uffff').localeCompare(b.bookAuthor ?? '\uffff'));
		if (sort === 'year') list.sort((a, b) => (a.firstPublishYear ?? 9999) - (b.firstPublishYear ?? 9999));
		return list;
	});

	const target = (b: ShelfItem) => ({ bookId: b.bookId, title: b.title, bookAuthor: b.bookAuthor, coverUrl: coverUrl(b.coverI, 'M') });

	/** For evenings when choosing is the hard part. Never the same one twice running. */
	let chosen = $state<ShelfItem | null>(null);
	function choose() {
		const others = shelf.items.filter((b) => b.id !== chosen?.id);
		chosen = others[Math.floor(Math.random() * others.length)] ?? chosen;
	}
</script>

<Meta title="Shelf" description="Books you mean to read." noindex />

<SignInGate title="Your shelf" reason="Sign in to keep a list of books you mean to read.">
	<div class="shell library-page">
		<LibraryNav />
		<header class="pagehead">
			<div>
				<h1>Shelf</h1>
				<p>{shelf.items.length ? `${count(shelf.items.length, 'book')} waiting` : 'Books you mean to read'}</p>
			</div>
			{#if shelf.items.length}<a class="btn" href="/search"><Search size={16} />Find a book</a>{/if}
		</header>
		{#if shelf.items.length > 1}
			<div class="tools">
				<input class="input" type="search" placeholder="Filter" aria-label="Filter your shelf" bind:value={filter} />
				<select class="input" aria-label="Sort by" bind:value={sort}>
					{#each Object.entries(SORTS) as [id, label] (id)}<option value={id}>{label}</option>{/each}
				</select>
				<button type="button" class="btn" title="Pick one for me" aria-label="Pick one for me" onclick={choose}><Dices size={16} /></button>
			</div>
		{/if}

		{#if shelf.status === 'failed'}
			<LoadError message="Your shelf could not be loaded." retry={() => shelf.load(auth.userId, true)} />
		{:else if shelf.status !== 'ready'}
			<Skeleton kind="covers" rows={12} />
		{:else if !shelf.items.length}
			<Empty title="An empty shelf" body="Find a book and mark it “Want to read”. It will wait here."><a class="btn" href="/search"><Search size={15} />Find a book</a></Empty>
		{:else if !books.length}
			<Empty title="Nothing matches “{filter.trim()}”" />
		{:else}
			<ul>
				{#each books as book (book.id)}
					<li>
						<a href={bookHref(book.bookId)}>
							<Cover src={coverUrl(book.coverI, 'M')} title={book.title} author={book.bookAuthor} />
							<b>{book.title}</b>
							{#if book.bookAuthor}<span>{book.bookAuthor}</span>{/if}
						</a>
						<div class="actions">
							<button class="start" type="button" onclick={() => dialogs.editLog(target(book), null, true)}><BookOpen size={14} />Start</button>
							<Menu label="More actions for {book.title}">
								<button type="button" onclick={() => (dialogs.lists = target(book))}><List size={15} />Add to list</button>
								<button type="button" onclick={() => dialogs.editLog(target(book))}><Plus size={14} />Log a book</button>
								<button type="button" aria-label="Remove {book.title} from your shelf" class="danger" onclick={() => shelf.remove(book.bookId)}><X size={14} />Remove from shelf</button>
							</Menu>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</SignInGate>

{#if chosen}
	{const book = $derived(chosen)}
	<Sheet title="Read this one" onclose={() => (chosen = null)}>
		<a class="chosen" href={bookHref(book.bookId)}>
			<Cover src={coverUrl(book.coverI, 'M')} title={book.title} author={book.bookAuthor} eager />
			<span><b>{book.title}</b>{#if book.bookAuthor}<small>{book.bookAuthor}</small>{/if}</span>
		</a>
		{#snippet footer()}
			<button type="button" class="btn" onclick={choose}>Another</button>
			<button type="button" class="btn btn--primary" onclick={() => ((chosen = null), dialogs.editLog(target(book), null, true))}>Start reading</button>
		{/snippet}
	</Sheet>
{/if}

<style>
	.chosen {
		display: grid;
		grid-template-columns: 7rem minmax(0, 1fr);
		align-items: center;
		gap: 1.25rem;
	}
	.chosen b {
		font-size: 1.25rem;
		-webkit-line-clamp: 5;
		line-clamp: 5;
	}
	.chosen small {
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.tools {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto;
		gap: 0.5rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid var(--rule);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.25rem, 1fr));
		gap: 1.25rem 0.875rem;
		padding-top: 1.25rem;
	}
	li {
		display: flex;
		flex-direction: column;
	}
	li > a {
		flex: 1;
	}
	b,
	li > a > span {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	b {
		-webkit-line-clamp: 2;
		line-clamp: 2;
		margin-top: 0.625rem;
		font: 400 0.875rem/1.3 var(--dm);
	}
	li > a > span {
		-webkit-line-clamp: 1;
		line-clamp: 1;
		margin-top: 0.125rem;
		font-size: 0.75rem;
		color: var(--hint);
	}
	li > a:hover b {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}
	.actions {
		display: flex;
		justify-content: space-between;
		margin-top: 0.25rem;
	}
	.start {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		font-size: 0.8125rem;
		color: var(--muted);
	}
	.start:hover { color: var(--ink); }
	@media (min-width: 600px) {
		.tools { grid-template-columns: minmax(12rem, 20rem) auto auto; justify-content: start; }
		ul {
			grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
			gap: 2rem 1.75rem;
		}
	}
</style>
