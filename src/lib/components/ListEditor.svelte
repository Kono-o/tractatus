<script lang="ts">
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import LogOut from '@lucide/svelte/icons/log-out';
	import MessageSquareText from '@lucide/svelte/icons/message-square-text';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import Check from '@lucide/svelte/icons/check';
	import Globe from '@lucide/svelte/icons/globe';
	import ListOrdered from '@lucide/svelte/icons/list-ordered';
	import Lock from '@lucide/svelte/icons/lock';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resizeCover } from '$lib/api/books';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { deleteList, saveList } from '$lib/api/mutations';
	import type { BookListDetail, Favorite, ListBook } from '$lib/api/schema';
	import { count } from '$lib/format';
	import { listHref } from '$lib/links';
	import { unfold } from '$lib/motion';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import BookPicker from './BookPicker.svelte';
	import Confirm from './Confirm.svelte';
	import Cover from './Cover.svelte';
	import Eye from './Eye.svelte';
	import Note from './Note.svelte';
	import Sheet from './Sheet.svelte';

	let { list = null }: { list?: BookListDetail | null } = $props();
	const MAX = 200;
	const owner = auth.userId;
	let mounted = false;
	const active = () => mounted && !!owner && auth.userId === owner;

	// The page keys this by list, so the prop is only a starting value.
	// svelte-ignore state_referenced_locally
	const start = { title: list?.title ?? '', description: list?.description ?? '', ranked: list?.ranked ?? false, isPublic: list?.isPublic ?? true, books: list?.books ?? [] };
	let form = $state<{ title: string; description: string; ranked: boolean; isPublic: boolean; books: ListBook[] }>({ ...start, books: start.books.map(book => ({ ...book })) });
	const dirty = $derived(JSON.stringify(form) !== JSON.stringify(start));
	/** Books whose note is open for writing, besides those that have one. */
	let noting = $state<string[]>([]);
	let picking = $state(false);
	let deleting = $state(false);
	let leaving = $state<URL | null>(null);
	let busy = $state(false);
	let error = $state('');
	let done = false;
	let titleBox = $state<HTMLInputElement>();
	let dragged = $state<string | null>(null);
	let rows = $state<HTMLElement>();

	onMount(() => {
		mounted = true;
		if (!list) titleBox?.focus();
		return () => { mounted = false; };
	});

	function add(book: Favorite) {
		if (form.books.length >= MAX) return void toasts.error(`A list can have up to ${MAX} books.`);
		if (!form.books.some((b) => b.bookId === book.bookId)) {
			form.books.push({ ...book, note: '' });
		}
	}
	function move(from: number, to: number) {
		if (busy || from < 0 || from >= form.books.length || to < 0 || to >= form.books.length || from === to) return;
		const [book] = form.books.splice(from, 1);
		form.books.splice(to, 0, book);
		buzz('tick');
	}

	/** Dragging by the cover: wherever the pointer is, that is where the book goes. */
	function dragOver(event: PointerEvent) {
		if (busy || !dragged || !rows) return;
		event.preventDefault();
		const items = [...rows.children] as HTMLElement[];
		const from = form.books.findIndex((b) => b.bookId === dragged);
		const to = items.findIndex((el) => {
			const { top, bottom } = el.getBoundingClientRect();
			return event.clientY >= top && event.clientY < bottom;
		});
		if (from < 0 || to < 0 || to === from) return;
		// Only once past the middle, or two rows of different height would trade places forever.
		const { top, height } = items[to].getBoundingClientRect();
		if (to > from ? event.clientY > top + height / 2 : event.clientY < top + height / 2) move(from, to);
	}

	async function save(event?: SubmitEvent) {
		event?.preventDefault();
		if (busy || !active() || deleting || leaving) return;
		if (!form.title.trim()) {
			error = 'Give it a title first.';
			titleBox?.focus();
			return;
		}
		busy = true;
		dragged = null;
		error = '';
		try {
			const result = await saveList({ id: list?.id ?? null, ...$state.snapshot(form) });
			if (!active()) return;
			if (!result.ok) throw new Error(result.message);
			done = true;
			await goto(result.isPublic ? listHref(auth.username!, result.slug) : '/lists', { replaceState: true });
		} catch (e) {
			done = false;
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	async function remove() {
		if (!list || busy || !active()) return;
		busy = true;
		try {
			const result = await deleteList(list.id);
			if (!active()) return;
			if (!result.ok && result.error !== 'not_found') throw new Error(result.message);
			done = true;
			await goto('/lists', { replaceState: true });
		} catch (e) {
			done = false;
			throw e;
		} finally {
			busy = false;
		}
	}

	beforeNavigate(({ to, cancel, willUnload }) => {
		if (done || !active() || (!dirty && !busy)) return;
		cancel();
		if (!busy && !willUnload && to?.url) leaving = to.url;
	});

	const formId = $props.id();
</script>

<div class="shell shell--narrow" aria-busy={busy}>
	<header>
		<a class="iconbtn" inert={busy} href="/lists" aria-label="Back to your lists"><ArrowLeft size={19} /></a>
		<h1>{list ? 'Edit list' : 'New list'}</h1>
		<button type="submit" form={formId} class="btn btn--primary" disabled={busy || (Boolean(list) && !dirty)}>{#if busy}<Eye open={1} from={0} mood="reading" size={16} />Saving…{:else}<Check size={15} />Save{/if}</button>
	</header>

	<form inert={busy} id={formId} data-form="list-form" onsubmit={save}>
		<label class="field"><span>Title</span><input class="input" bind:this={titleBox} maxlength="120" placeholder="Philosophy with a hammer" bind:value={form.title} /></label>
		<label class="field"><span>Description</span><textarea class="input" rows="2" maxlength="1000" placeholder="What holds them together" bind:value={form.description}></textarea></label>
		<div class="checks">
			<label><input type="checkbox" bind:checked={form.ranked} /><ListOrdered size={16} />Numbered, best first</label>
			<label><input type="checkbox" bind:checked={form.isPublic} />{#if form.isPublic}<Globe size={16} />{:else}<Lock size={16} />{/if}Anyone can see it</label>
		</div>
		<Note of={error} />
	</form>

	<h2 class="section-title">{form.books.length ? count(form.books.length, 'book') : 'Books'}</h2>
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<ol inert={busy} bind:this={rows} onlostpointercapture={() => (dragged = null)} onpointermove={dragOver} onpointerup={() => (dragged = null)} onpointercancel={() => (dragged = null)}>
		{#each form.books as book, i (book.bookId)}
			<li class={{ dragged: dragged === book.bookId }} animate:flip={{ duration: 280 }} in:unfold|local>
				{#if form.ranked}<span class="n">{i + 1}</span>{/if}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<span
					class="cover"
					title="Drag to move"
					onpointerdown={(e) => {
						if (!e.isPrimary || e.button !== 0 || busy) return;
						e.preventDefault();
						// The list hears the moves, so the row may travel under the pointer.
						rows?.setPointerCapture(e.pointerId);
						dragged = book.bookId;
						buzz('tap');
					}}><Cover src={resizeCover(book.coverUrl, 'S')} title={book.title} /></span
				>
				<div>
					<b>{book.title}</b>
					{#if book.bookAuthor}<small>{book.bookAuthor}</small>{/if}
					{#if book.note || noting.includes(book.bookId)}
						<textarea class="input" rows="1" maxlength="500" aria-label="Note on {book.title}" placeholder="Why it is here" bind:value={book.note}></textarea>
					{/if}
				</div>
				<span class="acts">
					{#if !book.note && !noting.includes(book.bookId)}<button type="button" class="iconbtn" aria-label="Add a note to {book.title}" title="Add a note" onclick={() => noting.push(book.bookId)}><MessageSquareText size={15} /></button>{/if}
					<button type="button" class="iconbtn" aria-label="Move {book.title} up" disabled={i === 0} onclick={() => move(i, i - 1)}><ChevronUp size={16} /></button>
					<button type="button" class="iconbtn" aria-label="Move {book.title} down" disabled={i === form.books.length - 1} onclick={() => move(i, i + 1)}><ChevronDown size={16} /></button>
					<button type="button" class="iconbtn" aria-label="Remove {book.title}" onclick={() => form.books.splice(i, 1)}><X size={15} /></button>
				</span>
			</li>
		{/each}
	</ol>
	<div class="foot" inert={busy}>
		<button type="button" class="btn" disabled={form.books.length >= MAX} onclick={() => (picking = true)}><Plus size={15} />Add books</button>
		{#if list}<button type="button" class="btn btn--quiet danger" onclick={() => (deleting = true)}><Trash2 size={15} />Delete list</button>{/if}
	</div>
</div>

{#if picking}
	<Sheet title="Add books" onclose={() => (picking = false)} wide>
		<BookPicker onpick={add} taken={form.books.map((b) => b.bookId)} />
		{#snippet footer()}<button type="button" class="btn btn--primary" onclick={() => (picking = false)}>Done</button>{/snippet}
	</Sheet>
{/if}
{#if deleting}
	<Confirm title="Delete this list?" body="The books stay in your diary and on your shelf. The list itself cannot be brought back." action="Delete" onconfirm={remove} onclose={() => (deleting = false)} />
{/if}
{#if leaving}
	{const to = $derived(leaving)}
	<Confirm title="Leave without saving?" body="Your changes to this list will be lost." action="Leave" icon={LogOut} onconfirm={async () => { done = true; try { await goto(to); } finally { done = false; } }} onclose={() => (leaving = null)} />
{/if}

<style>
	header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding-block: 1.25rem;
	}
	header .iconbtn {
		margin-left: -0.625rem;
	}
	h1 {
		margin-right: auto;
		font-size: 1.625rem;
	}
	form {
		display: grid;
		gap: 1.25rem;
	}
	textarea {
		field-sizing: content;
		font: 400 1.0625rem/1.5 var(--text);
	}
	.checks {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.75rem;
		font-size: 0.875rem;
	}
	.checks label {
		display: inline-flex;
		align-items: center;
		gap: 0.625rem;
		min-height: 2.25rem;
		cursor: pointer;
	}
	.checks label :global(svg) {
		color: var(--hint);
		transition: color 0.2s;
	}
	.checks label:has(:checked) :global(svg) {
		color: var(--indigo);
	}
	.section-title {
		margin-top: 2.25rem;
	}
	li {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding-block: 0.875rem;
		border-bottom: 1px solid;
		border-image: var(--hair);
		border-radius: 0;
		background: var(--bg);
		transition: scale 0.3s var(--spring), background-color 0.2s, border-radius 0.2s, box-shadow 0.3s;
	}
	/* Lifted off the page while it is carried. */
	.dragged {
		position: relative;
		z-index: 1;
		scale: 1.02;
		border-radius: 1rem;
		background: var(--card);
		box-shadow: 0 0 0 0.625rem var(--card), 0 1rem 2.25rem rgb(0 0 0 / 0.3);
	}
	.dragged .cover {
		cursor: grabbing;
		rotate: -3deg;
	}
	li > div {
		flex: 1;
		min-width: 0;
	}
	li .input {
		min-height: 2.5rem;
		margin-top: 0.5rem;
	}
	.n {
		min-width: 1.5rem;
		font: 360 1.5rem/1 var(--title);
		font-variant-numeric: lining-nums;
		text-align: right;
		color: var(--indigo);
	}
	.cover {
		flex: none;
		width: 2.75rem;
		transition: rotate 0.3s var(--spring);
		cursor: grab;
		touch-action: none;
	}
	b,
	small {
		display: block;
	}
	b {
		font: 430 1.125rem/1.25 var(--title);
		letter-spacing: -0.012em;
	}
	small {
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.acts {
		display: flex;
		margin-right: -0.5rem;
	}
	.acts .iconbtn {
		width: 2rem;
	}
	.acts .iconbtn:disabled {
		opacity: 0.3;
	}
	.foot {
		display: flex;
		justify-content: space-between;
		padding-top: 1.25rem;
	}
	.danger {
		color: var(--danger);
	}
</style>
