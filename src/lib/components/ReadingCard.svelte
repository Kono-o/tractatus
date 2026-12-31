<script lang="ts">
	import BookCheck from '@lucide/svelte/icons/book-check';
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { setReadingProgress } from '$lib/api/mutations';
	import { getBook } from '$lib/api/books';
	import type { OwnLog } from '$lib/api/schema';
	import { count, today } from '$lib/format';
	import { swap } from '$lib/motion';
	import { buzz } from '$lib/touch';
	import { bookHref } from '$lib/links';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import Cover from './Cover.svelte';
	import Digits from './Digits.svelte';
	import Note from './Note.svelte';

	/** A book you are in the middle of: how far, and the two things to say next. */
	let { log, showCover = true }: { log: OwnLog; showCover?: boolean } = $props();

	let editing = $state(false);
	let page = $state<number | null>(null);
	let total = $state<number | null>(null);
	let busy = $state(false);
	let error = $state('');
	/** Pages turned since the last time, said once as they are written down. */
	let turned = $state(0);
	const share = $derived(log.page && log.pageCount ? Math.min(1, log.page / log.pageCount) : 0);

	let lookup = 0;
	function open() {
		const request = ++lookup;
		const id = log.id;
		page = log.page ?? null;
		total = log.pageCount ?? null;
		error = '';
		turned = 0;
		editing = true;
		if (!total) {
			getBook(fetch, log.bookId)
				.then(({ pages }) => {
					if (request === lookup && id === log.id && editing && !busy && pages && pages <= 50000 && pages >= (page ?? 0)) total ??= pages;
				})
				.catch(() => {});
		}
	}
	const finish = () => dialogs.editLog(log, { ...log, pageCount: editing ? total ?? log.pageCount : log.pageCount, endDate: today() });

	async function save(event: SubmitEvent) {
		event.preventDefault();
		const reader = auth.userId;
		if (!reader || busy || page == null || !Number.isInteger(page)) return;
		const submitted = log;
		lookup++;
		if (page < 0 || page > (total ?? log.pageCount ?? 50000)) {
			error = 'The page must be within the length of the book.';
			return;
		}
		if (page === (total ?? log.pageCount)) {
			finish();
			editing = false;
			return;
		}
		busy = true;
		error = '';
		try {
			const result = await setReadingProgress(submitted.id, page, total ?? null);
			if (reader !== auth.userId || log.id !== submitted.id) return;
			if (!result.ok) throw new Error(result.message);
			const current = diary.of(submitted.bookId);
			if (current && (current.id !== submitted.id || current.endDate || current.updatedAt > result.updatedAt)) {
				void diary.need(reader, true);
				return;
			}
			turned = Math.max(0, page - (submitted.page ?? 0));
			diary.put(result);
			dialogs.logsRevision++;
			editing = false;
			buzz('tap');
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<article class={{ bare: !showCover }}>
	{#if showCover}<a href={bookHref(log.bookId)} tabindex="-1" aria-hidden="true"><Cover src={log.coverUrl} title={log.title} /></a>{/if}
	<div>
		{#if showCover}<h3><a href={bookHref(log.bookId)}>{log.title}</a></h3>{/if}
		{#if editing}
			<form inert={busy} onsubmit={save} in:swap>
				<label>Page <input class="input" type="number" inputmode="numeric" min="0" max={total ?? 50000} required {@attach (node) => (node.focus(), node.select())} bind:value={page} /></label>
				<label>of <input class="input" type="number" inputmode="numeric" min="1" max="50000" aria-label="Pages in the book" oninput={() => lookup++} bind:value={total} /></label>
				<button type="submit" class="btn btn--primary" disabled={busy}>Save</button>
				<button type="button" class="btn btn--quiet" onclick={() => (editing = false)}>Cancel</button>
			</form>
			<Note slim of={error} />
		{:else}
			<div in:swap>
				<p>{#if log.page}Page {log.page}{#if log.pageCount}{' '}of {log.pageCount}<span class="share">{#if turned}<small>{count(turned, 'page')} on</small>{/if}<Digits of={Math.round(share * 100)} />%</span>{/if}{:else}Just started{/if}</p>
				<div class="track" role="progressbar" aria-label="How far you are" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(share * 100)}><i class={{ turned }} style:width="{share * 100}%" style:--far={share}><b class="flow"></b></i></div>
				<div class="acts">
					<button type="button" class="btn" onclick={open}><Bookmark size={14} />Update page</button>
					<button type="button" class="btn btn--quiet" onclick={finish}><BookCheck size={14} />I finished it</button>
				</div>
			</div>
		{/if}
	</div>
</article>

<style>
	article {
		display: grid;
		grid-template-columns: 3.75rem minmax(0, 1fr);
		gap: 0.875rem;
		align-items: center;
		padding: 0.6875rem 0.875rem 0.6875rem 0.6875rem;
		border-radius: 1.125rem;
		background: var(--surf);
	}
	.bare {
		grid-template-columns: minmax(0, 1fr);
		padding: 0.875rem 1rem;
	}
	h3 {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 1.1875rem;
	}
	h3 a:hover {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}
	p {
		display: flex;
		justify-content: space-between;
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
		color: var(--hint);
	}
	.track {
		height: 4px;
		margin-block: 0.4375rem 0.625rem;
		border-radius: 99px;
		background: var(--btn-over);
	}
	i {
		position: relative;
		display: block;
		min-width: 4px;
		height: 100%;
		border-radius: 99px;
		transition: width 0.7s var(--ease);
	}
	.flow {
		--from: color-mix(in srgb, var(--sky) 55%, var(--bg));
		--to: var(--sky);
		height: 100%;
	}
	.share {
		display: inline-flex;
		align-items: baseline;
	}
	.share small {
		margin-right: 0.625rem;
		font-size: 0.75rem;
		color: var(--sky);
	}
	@media (prefers-reduced-motion: no-preference) {
		.share small { animation: said 3.4s var(--ease) both; }
		.turned::before {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: inherit;
			background: linear-gradient(90deg, transparent, #fff, transparent) 0 0 / 40% 100% no-repeat;
			animation: along 1.1s 0.2s var(--ease) both;
		}
	}
	@keyframes said {
		from { opacity: 0; translate: 0 10px; }
		12%, 80% { opacity: 1; translate: 0 0; }
		to { opacity: 0; translate: 0 -6px; }
	}
	@keyframes along {
		from { background-position: -70% 0; opacity: 1; }
		to { background-position: 170% 0; opacity: 0; }
	}
	/* A ribbon hangs where you stopped. */
	.track:not([aria-valuenow='0']) i::after {
		content: '';
		position: absolute;
		top: -3px;
		right: -4px;
		width: 8px;
		height: 14px;
		border-radius: 1px 1px 0 0;
		background: var(--sky);
		clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%);
	}
	.acts {
		display: flex;
		gap: 0.25rem;
	}
	.acts .btn {
		min-width: 0;
		min-height: 2rem;
		gap: 0.3125rem;
		padding: 0.25rem 0.6875rem;
		font-size: 0.8125rem;
	}
	form {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4375rem;
		margin-top: 0.5rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	label {
		display: inline-flex;
		align-items: center;
		gap: 0.4375rem;
	}
	.input {
		width: 4.25rem;
		min-height: 2.375rem;
		padding: 0.25rem 0.5rem;
		text-align: center;
		color: var(--ink);
		appearance: textfield;
	}
	@media (pointer: coarse) {
		.acts .btn { min-height: 2.25rem; }
	}
</style>
