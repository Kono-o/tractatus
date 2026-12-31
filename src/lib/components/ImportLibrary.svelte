<script lang="ts">
	import Upload from '@lucide/svelte/icons/upload';
	import BookDown from '@lucide/svelte/icons/book-down';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import X from '@lucide/svelte/icons/x';
	import { beforeNavigate } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { searchBooks } from '$lib/api/books';
	import { errorMessage } from '$lib/api/errors';
	import { importLibrary, type ImportItem } from '$lib/api/mutations';
	import { count } from '$lib/format';
	import { findBook, readLibrary, type Reading, type Row } from '$lib/import';
	import { searchHref } from '$lib/links';
	import { diary } from '$lib/stores/diary.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import Eye from './Eye.svelte';
	import Note from './Note.svelte';

	let { ondone }: { ondone?: () => void } = $props();

	let picker = $state<HTMLInputElement>();
	let reading = $state.raw<Reading | null>(null);
	let phase = $state<'idle' | 'ready' | 'working' | 'done'>('idle');
	let error = $state('');
	let looked = $state(0);
	let lost = $state.raw<Row[]>([]);
	let result = $state({ logs: 0, shelf: 0, skipped: 0 });
	let stopped = $state(false);
	let disposed = false;
	let selection = 0;
	const owner = auth.userId;
	const active = () => !disposed && !!owner && owner === auth.userId;

	const tally = $derived.by(() => {
		const of = (status: Row['status']) => reading?.rows.filter((r) => r.status === status).length ?? 0;
		return { read: of('read'), reading: of('reading'), want: of('want') };
	});

	async function choose(file: File | undefined) {
		if (!file || !active() || phase === 'working') return;
		const request = ++selection;
		error = '';
		try {
			if (file.size > 20_000_000) throw new Error('That file is too large.');
			const csv = await file.text();
			if (request !== selection || !active()) return;
			const found = readLibrary(csv);
			if (!found.rows.length) throw new Error('There are no books in that file.');
			reading = found;
			phase = 'ready';
		} catch (e) {
			if (request === selection && active()) error = errorMessage(e);
		}
	}

	const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
	const search = async (query: string) => {
		for (let attempt = 0; ; attempt++) {
			try {
				if (stopped || !active()) return [];
				return (await searchBooks(fetch, query)).items;
			} catch (e) {
				if (attempt === 2 || stopped) throw e;
				await pause(1500 * (attempt + 1));
			}
		}
	};

	async function start() {
		if (!reading || !active() || phase !== 'ready') return;
		const rows = reading.rows;
		phase = 'working';
		error = '';
		stopped = false;
		[looked, lost] = [0, []];
		result = { logs: 0, shelf: 0, skipped: 0 };
		let misses = 0;
		const missing: Row[] = [];
		const resolve = async (source: Row): Promise<ImportItem | null> => {
			const { bookId, isbn, ...row } = source;
			if (bookId) return { ...row, bookId, coverI: null };
			try {
				const book = await findBook(source, search);
				misses = 0;
				if (book) return { ...row, bookId: book.olid, title: book.title, bookAuthor: book.author ?? row.bookAuthor, year: book.year ?? row.year, coverI: book.coverI };
			} catch (e) {
				if (++misses >= 6) throw e;
			}
			return null;
		};
		try {
			// Resolve up to three titles concurrently. Commit in file order, one batch at a time.
			const ready: ImportItem[] = [];
			for (let i = 0; i < rows.length && active() && !stopped; i += 3) {
				const group = rows.slice(i, i + 3);
				const found = await Promise.allSettled(group.map(resolve));
				if (!active() || stopped) break;
				for (const [index, item] of found.entries()) {
					if (item.status === 'rejected') throw item.reason;
					if (item.value) ready.push(item.value);
					else missing.push(group[index]);
					looked++;
				}
				const last = i + group.length === rows.length;
				while (active() && !stopped && ready.length && (last || ready.length >= 100)) {
					const r = await importLibrary(ready.splice(0, 100));
					if (!active()) return;
					if (!r.ok) throw new Error(r.message);
					result = { logs: result.logs + r.logs, shelf: result.shelf + r.shelf, skipped: result.skipped + r.skipped };
				}
			}
		} catch (e) {
			stopped = true;
			error = `${errorMessage(e)} Choose the same file again to continue. Books already imported will be skipped.`;
		}
		if (!active()) return;
		lost = missing;
		phase = 'done';
		if (auth.userId) {
			void diary.need(auth.userId, true);
			void shelf.load(auth.userId, true);
		}
		void auth.refreshProfile();
		ondone?.();
	}

	beforeNavigate(({ cancel }) => {
		if (phase === 'working' && !confirm('Your books are still being imported. Leave anyway?')) cancel();
	});
	$effect(() => () => {
		disposed = true;
		stopped = true;
	});
</script>

<div>
	<input bind:this={picker} type="file" accept=".csv,text/csv" hidden aria-label="Library file" onchange={(e) => (void choose(e.currentTarget.files?.[0]), (e.currentTarget.value = ''))} />
	{#if phase === 'idle'}
		<p>Bring your books, ratings and reviews from Goodreads or StoryGraph.</p>
		<button type="button" class="btn" onclick={() => picker?.click()}><Upload size={15} />Choose a CSV file</button>
		<p class="help">On Goodreads: My Books, then Import and export, then Export library. On StoryGraph: Manage Account, then Export StoryGraph Library. Books already in your diary are left as they are.</p>
	{:else if phase === 'ready' && reading}
		<p><b>{count(reading.rows.length, 'book')} from {reading.source}</b>: {tally.read} read, {tally.reading} being read, {tally.want} to read.</p>
		{#if reading.unfinished}<p class="help">{count(reading.unfinished, 'book')} on other shelves, or never finished, will be left out.</p>{/if}
		<p class="help">Reviews will be public, like everything in your diary.</p>
		<div class="buttons"><button type="button" class="btn btn--primary" onclick={start}><BookDown size={15} />Import</button><button type="button" class="btn btn--quiet" onclick={() => (phase = 'idle')}>Cancel</button></div>
	{:else if phase === 'working' && reading}
		<p role="status" class="landed"><Eye open={1} from={0} mood="searching" size={19} />Finding your books: {looked} of {reading.rows.length}</p>
		<progress max={reading.rows.length} value={looked} aria-label="Import"></progress>
		<div class="buttons"><button type="button" class="btn btn--quiet" disabled={stopped} onclick={() => (stopped = true)}><X size={15} />{stopped ? 'Stopping…' : 'Stop'}</button></div>
		<p class="help">Keep this page open.</p>
	{:else if phase === 'done'}
		{#if stopped && !error}<p>Import stopped. Choose the same file to continue. Books already imported will be skipped.</p>{/if}
		<p role="status" class="landed"><CircleCheck size={17} /><b>{count(result.logs, 'book')} added to your diary, {result.shelf} to your shelf.</b>{result.skipped ? ` ${result.skipped} were already there.` : ''}</p>
		{#if lost.length}
			<details>
				<summary>{count(lost.length, 'book')} could not be found</summary>
				<ul>{#each lost as row, i (i)}<li><a class="link" href={searchHref(`${row.title} ${row.bookAuthor ?? ''}`.trim())}>{row.title}</a>{row.bookAuthor ? `, ${row.bookAuthor}` : ''}</li>{/each}</ul>
			</details>
		{/if}
		<div class="buttons"><a class="btn" href="/diary"><CalendarDays size={15} />Open your diary</a><button type="button" class="btn btn--quiet" onclick={() => (phase = 'idle')}><Upload size={15} />Import another file</button></div>
	{/if}
	<Note of={error} />
</div>

<style>
	div {
		display: grid;
		justify-items: start;
		gap: 0.75rem;
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	p {
		font-size: 0.9375rem;
		color: var(--muted);
	}
	.landed > :global(svg) {
		display: inline;
		margin-right: 0.4375rem;
		vertical-align: -0.2em;
		color: var(--sage);
	}
	b {
		font-weight: 560;
		color: var(--ink);
	}
	.help {
		margin: 0;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	progress {
		appearance: none;
		width: 100%;
		height: 6px;
		border: 0;
		border-radius: 6px;
		overflow: hidden;
		background: var(--sage-tint);
	}
	progress::-webkit-progress-bar {
		background: var(--sage-tint);
	}
	progress::-webkit-progress-value {
		border-radius: 6px;
		background: var(--sage);
		transition: inline-size 0.2s;
	}
	progress::-moz-progress-bar {
		background: var(--sage);
	}
	summary {
		cursor: pointer;
		font-size: 0.875rem;
	}
	ul {
		max-height: 16rem;
		margin-top: 0.5rem;
		overflow-y: auto;
		font-size: 0.8125rem;
	}
	li {
		padding-block: 0.25rem;
	}
</style>
