<script lang="ts">
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import LibraryBig from '@lucide/svelte/icons/library-big';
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
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import { prefersReducedMotion } from 'svelte/motion';
	import { swap } from '$lib/motion';
	import { buzz, spark } from '$lib/touch';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Shelf from '$lib/components/Shelf.svelte';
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

	/** Every cover, or all of them standing together. */
	let standing = $state(false);
	const VIEW = 'tractatus:shelf-view';
	onMount(() => {
		try {
			standing = localStorage.getItem(VIEW) === 'spines';
		} catch {
			// Without storage it begins with the covers.
		}
	});
	function turn() {
		standing = !standing;
		try {
			localStorage.setItem(VIEW, standing ? 'spines' : 'covers');
		} catch {
			// Then it is only for now.
		}
	}
	const backs = $derived(books.map((book) => ({ ...book, coverUrl: coverUrl(book.coverI, 'M') })));

	const target = (b: ShelfItem) => ({ bookId: b.bookId, title: b.title, bookAuthor: b.bookAuthor, coverUrl: coverUrl(b.coverI, 'M') });

	/** For evenings when choosing is the hard part. Never the same one twice running. */
	let chosen = $state<ShelfItem | null>(null);
	/** The covers are still going by. */
	let dealing = $state(false);
	let card = $state<HTMLElement>();
	async function choose() {
		if (dealing) return;
		const before = chosen?.id;
		const others = shelf.items.filter((b) => b.id !== before);
		const pick = others[Math.floor(Math.random() * others.length)] ?? chosen;
		dealing = !prefersReducedMotion.current && shelf.items.length > 2;
		// Slower and slower, like a wheel running out.
		for (let i = 0; dealing && i < 9; i++) {
			chosen = shelf.items[(i * 7 + shelf.items.indexOf(pick!)) % shelf.items.length];
			buzz('tick');
			await new Promise((done) => setTimeout(done, 55 + i * i * 3));
			// Closed before it had settled.
			if (!chosen) return void (dealing = false);
		}
		chosen = pick;
		if (dealing) setTimeout(() => spark(card, 'glints'), 200);
		dealing = false;
	}
</script>

<Meta title="Shelf" description="Books you mean to read." noindex />

<SignInGate title="Your shelf" reason="Sign in to keep a list of books you mean to read.">
	<div class="shell library-page">
		<header class="pagehead">
			<div>
				<h1>Shelf</h1>
				<p>{shelf.items.length ? `${count(shelf.items.length, 'book')} waiting` : 'Books you mean to read'}</p>
			</div>
		{#if shelf.items.length > 1}
			<div class="tools">
				<input class="input" type="search" placeholder="Filter" aria-label="Filter your shelf" bind:value={filter} />
				<select class="input" aria-label="Sort by" bind:value={sort}>
					{#each Object.entries(SORTS) as [id, label] (id)}<option value={id}>{label}</option>{/each}
				</select>
				<button type="button" class="btn" title="Pick one for me" aria-label="Pick one for me" onclick={choose}><Dices size={17} /><span>Pick for me</span></button>
				<button type="button" class="iconbtn" aria-label={standing ? 'Show covers' : 'Show on shelves'} title={standing ? 'Show covers' : 'Show on shelves'} onclick={turn}>{#if standing}<LayoutGrid size={16} />{:else}<LibraryBig size={16} />{/if}</button>
			</div>
		{/if}
		</header>

		{#if shelf.status === 'failed'}
			<LoadError message="Your shelf could not be loaded." retry={() => shelf.load(auth.userId, true)} />
		{:else if shelf.status !== 'ready'}
			<Skeleton kind="covers" rows={12} />
		{:else if !shelf.items.length}
			<Empty title="An empty shelf" body="Find a book and mark it “Want to read”. It will wait here."><a class="btn" href="/search"><Search size={15} />Find a book</a></Empty>
		{:else if !books.length}
			<Empty title="Nothing matches “{filter.trim()}”" />
		{:else if standing}
			<div class="standing" in:swap><Shelf books={backs} href={(book) => bookHref(book.bookId)} high={176} gap={26} lasts={900} delay={60} /></div>
		{:else}
			<ul>
				{#each books as book (book.id)}
					<li animate:flip={{ duration: 380 }} out:swap>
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
	<Sheet title={dealing ? 'Let me see' : 'Read this one'} onclose={() => (chosen = null)}>
		{#key book.id}<a class={['chosen', { dealing }]} in:swap={{ duration: dealing ? 90 : 420, y: dealing ? 26 : 12 }} href={bookHref(book.bookId)}>
			<i bind:this={card}><Cover src={coverUrl(book.coverI, 'M')} title={book.title} author={book.bookAuthor} eager /></i>
			<span><b>{book.title}</b>{#if book.bookAuthor}<small>{book.bookAuthor}</small>{/if}</span>
		</a>{/key}
		{#snippet footer()}
			<button type="button" class="btn" disabled={dealing} onclick={choose}><Dices size={16} />Another</button>
			<button type="button" class="btn btn--primary" disabled={dealing} onclick={() => ((chosen = null), dialogs.editLog(target(book), null, true))}>Start reading</button>
		{/snippet}
	</Sheet>
{/if}

<style>
	.standing {
		padding: 1rem 0.375rem 0.5rem;
	}
	.chosen {
		display: grid;
		grid-template-columns: 8rem minmax(0, 1fr);
		align-items: center;
		gap: 1.375rem;
	}
	.chosen i {
		display: block;
		border-radius: 4px;
	}
	.dealing span {
		opacity: 0.45;
	}
	.chosen b {
		font-size: 1.625rem;
		line-height: 1.12;
		-webkit-line-clamp: 5;
		line-clamp: 5;
	}
	.chosen small {
		font-size: 0.9375rem;
		color: var(--hint);
	}
	.tools {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto auto;
		align-items: center;
		gap: 0.5rem;
	}
	.tools .input {
		min-height: 2.5rem;
		padding-block: 0.375rem;
		border-radius: 99px;
		padding-left: 1.125rem;
	}
	.tools .btn:hover :global(svg) {
		transform: rotate(200deg);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr));
		gap: 0.75rem;
		padding-top: 0.25rem;
	}
	li {
		display: flex;
		flex-direction: column;
	}
	li > a {
		flex: 1;
	}
	b,
	li > a > span:last-child {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	b {
		-webkit-line-clamp: 2;
		line-clamp: 2;
		margin-top: 0.5rem;
		font: 430 1rem/1.18 var(--title);
		letter-spacing: -0.012em;
	}
	li > a > span:last-child {
		-webkit-line-clamp: 1;
		line-clamp: 1;
		margin-top: 0.125rem;
		font-size: 0.75rem;
		color: var(--hint);
	}
	.actions {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.start {
		display: inline-flex;
		align-items: center;
		gap: 0.4375rem;
		min-height: 2.375rem;
		font: 500 0.875rem var(--ui);
		color: var(--muted);
		transition: color 0.2s;
	}
	.start:hover { color: var(--sage); }
	@media (max-width: 899px) {
		.pagehead > div:first-child { display: contents; }
		.pagehead p { display: none; }
		.tools { flex: 1; }
	}
	@media (max-width: 599px) {
		.tools .btn { width: 2.75rem; padding: 0; }
		.tools .btn span { display: none; }
	}
	@media (min-width: 600px) {
		.tools { grid-template-columns: minmax(9rem, 14rem) auto auto; }
		ul {
			grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
			gap: 1.75rem 1.5rem;
		}
	}
</style>
