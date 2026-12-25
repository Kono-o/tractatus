<script lang="ts">
	import { errorMessage } from '$lib/api/errors';
	import { setReadingProgress } from '$lib/api/mutations';
	import { getBook } from '$lib/api/books';
	import type { OwnLog } from '$lib/api/schema';
	import { today } from '$lib/format';
	import { swap, unfold } from '$lib/motion';
	import { bookHref } from '$lib/links';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import Cover from './Cover.svelte';

	/** A book you are in the middle of: how far, and the two things to say next. */
	let { log, showCover = true }: { log: OwnLog; showCover?: boolean } = $props();

	let editing = $state(false);
	let page = $state<number | null>(null);
	let total = $state<number | null>(null);
	let busy = $state(false);
	let error = $state('');
	const share = $derived(log.page && log.pageCount ? Math.min(1, log.page / log.pageCount) : 0);

	function open() {
		page = log.page ?? null;
		total = log.pageCount ?? null;
		error = '';
		editing = true;
		if (!total) {
			getBook(fetch, log.bookId)
				.then(({ pages }) => (total ??= pages))
				.catch(() => {});
		}
	}
	const finish = () => dialogs.editLog(log, { ...log, endDate: today() });

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (busy || page === null || !Number.isFinite(page)) return;
		if (total && page >= total) {
			editing = false;
			return finish();
		}
		busy = true;
		error = '';
		try {
			const result = await setReadingProgress(log.id, page, total || null);
			if (!result.ok) throw new Error(result.message);
			diary.put(result);
			editing = false;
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
			<form onsubmit={save} in:swap>
				<label>Page <input class="input" type="number" inputmode="numeric" min="0" max={total ?? 50000} required {@attach (node) => (node.focus(), node.select())} bind:value={page} /></label>
				<label>of <input class="input" type="number" inputmode="numeric" min="1" max="50000" aria-label="Pages in the book" bind:value={total} /></label>
				<button type="submit" class="btn btn--primary" disabled={busy}>Save</button>
				<button type="button" class="btn btn--quiet" onclick={() => (editing = false)}>Cancel</button>
			</form>
			{#if error}<p class="help help--error" role="alert" transition:unfold>{error}</p>{/if}
		{:else}
			<div in:swap>
				<p>{#if log.page}Page {log.page}{#if log.pageCount}{' '}of {log.pageCount}<span>{Math.round(share * 100)}%</span>{/if}{:else}Just started{/if}</p>
				<div class="track" role="progressbar" aria-label="How far you are" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(share * 100)}><i style:width="{share * 100}%"></i></div>
				<div class="acts">
					<button type="button" class="btn" onclick={open}>Update page</button>
					<button type="button" class="btn btn--quiet" onclick={finish}>I finished it</button>
				</div>
			</div>
		{/if}
	</div>
</article>

<style>
	article {
		display: grid;
		grid-template-columns: 4.5rem minmax(0, 1fr);
		gap: 1.125rem;
		align-items: center;
	}
	.bare {
		grid-template-columns: minmax(0, 1fr);
		padding: 1rem 1.125rem;
		border-radius: 1rem;
		background: var(--surf);
	}
	.bare .btn { background: var(--raised); }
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
		margin-block: 0.5rem 0.75rem;
		border-radius: 99px;
		background: var(--raised);
	}
	i {
		position: relative;
		display: block;
		min-width: 4px;
		height: 100%;
		border-radius: 99px;
		background: var(--sky);
		transition: width 0.7s var(--ease);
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
		flex-wrap: wrap;
	}
	.acts .btn {
		min-height: 2rem;
		padding: 0.25rem 0.8125rem;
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
		.acts .btn { min-height: 2.5rem; }
	}
</style>
