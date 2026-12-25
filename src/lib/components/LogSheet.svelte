<script lang="ts">
	import { onMount } from 'svelte';
	import Heart from '@lucide/svelte/icons/heart';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { getBook, resizeCover } from '$lib/api/books';
	import { errorMessage } from '$lib/api/errors';
	import { deleteLog, saveLog } from '$lib/api/mutations';
	import type { LogCard } from '$lib/api/schema';
	import { auth } from '$lib/api/auth.svelte';
	import { today } from '$lib/format';
	import { reviewHref } from '$lib/links';
	import { keepReviewDraft, readReviewDraft } from '$lib/review-draft';
	import { share } from '$lib/share';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs, type LogTarget } from '$lib/stores/dialogs.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Confirm from './Confirm.svelte';
	import Cover from './Cover.svelte';
	import RatingInput from './RatingInput.svelte';
	import Sheet from './Sheet.svelte';

	let { book, existing, reading }: { book: LogTarget; existing: LogCard | null; reading: boolean } = $props();

	const REVIEW_MAX = 5000;
	const daysAgo = (n: number) => {
		const [y, m, d] = today().split('-').map(Number);
		return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
	};
	const blank = (log: LogCard | null) => ({
		id: log?.id ?? null,
		rating: log?.rating ?? null,
		liked: log?.liked ?? null,
		reread: log?.reread ?? false,
		review: log?.review ?? '',
		spoilers: log?.spoilers ?? false,
		reading: log ? !log.endDate : reading,
		// Without a start date the database stores the finish date. That is a placeholder, not an answer.
		startDate: log ? (log.startDate === log.endDate ? '' : (log.startDate ?? '')) : reading ? today() : '',
		endDate: log?.endDate ?? today(),
		page: log?.page ?? null,
		pageCount: log?.pageCount ?? null
	});

	// The layout keys this component by book, so the props are only starting values.
	// svelte-ignore state_referenced_locally
	let form = $state(blank(existing ?? diary.of(book.bookId)));
	// svelte-ignore state_referenced_locally
	let pristine = $state(JSON.stringify(form));
	let busy = $state(false);
	let error = $state('');
	let field = $state('');
	let notice = $state('');
	let restored = $state(false);
	let deleting = $state(false);
	let formEl = $state<HTMLFormElement>();
	const reviewed = $derived(form.review.trim() !== (JSON.parse(pristine) as typeof form).review.trim());

	onMount(() => {
		if (!existing && form.id) notice = 'You have logged this book. Here is what you said.';
		const draft = readReviewDraft(auth.userId, book.bookId);
		if (draft && draft.review.trim() && draft.review !== form.review) {
			Object.assign(form, draft);
			restored = true;
		}
	});

	// Phones close tabs without asking, so words are kept as they are typed.
	$effect(() => {
		const { rating, liked, reread, review, spoilers } = form;
		keepReviewDraft(auth.userId, book.bookId, reviewed && review.trim() ? { rating, liked, reread, review, spoilers } : null);
	});

	// "Page 40 of …": the catalogue usually knows.
	let asked = false;
	$effect(() => {
		if (!form.reading || form.pageCount || asked) return;
		asked = true;
		getBook(fetch, book.bookId)
			.then(({ pages }) => (form.pageCount ??= pages))
			.catch(() => {});
	});

	const close = () => (dialogs.log = null);

	function dismiss() {
		const { bookId } = book;
		const user = auth.userId;
		const kept = reviewed && form.review.trim();
		close();
		if (kept) toasts.show('Your review is kept on this device', { label: 'Discard', run: () => keepReviewDraft(user, bookId, null) });
	}

	function startOver() {
		form = blank(existing ?? diary.of(book.bookId));
		restored = false;
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		error = field = notice = '';
		// Closing the sheet takes the prop away with it.
		const { bookId, title } = book;
		const user = auth.userId;
		try {
			const page = form.reading && Number.isFinite(form.page) ? form.page : null;
			const result = await saveLog({
				id: form.id,
				...book,
				rating: form.rating,
				liked: form.liked,
				reread: form.reread,
				review: form.review,
				spoilers: form.spoilers && Boolean(form.review.trim()),
				startDate: form.startDate || null,
				endDate: form.reading ? null : form.endDate || today(),
				page,
				pageCount: page !== null || form.pageCount ? form.pageCount : null
			});
			if (result.ok) {
				const { offShelf, ...log } = result;
				diary.put(log);
				dialogs.logsRevision++;
				void auth.refreshProfile();
				close();
				keepReviewDraft(user, bookId, null);
				if (offShelf) shelf.took(bookId);
				const path = auth.username && reviewHref(auth.username, bookId);
				if (offShelf) toasts.show('Saved to your diary, and off your shelf', { label: 'Put it back', run: () => void shelf.add(offShelf) });
				else toasts.show('Saved to your diary', path ? { label: 'Share', run: () => void share(path, title) } : undefined);
				return;
			}
			if (result.error === 'exists') {
				// Keep anything just written; otherwise show what they said last time.
				const written = form.review.trim();
				form = { ...blank(result.log), ...(written ? { review: form.review } : {}) };
				pristine = JSON.stringify(blank(result.log));
				diary.put(result.log);
				notice = written
					? 'You logged this book before. Saving will replace that review with this one.'
					: 'You logged this book before. Here is what you wrote.';
				return;
			}
			error = result.message;
			field = result.error === 'validation' ? (result.field ?? '') : '';
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	async function remove() {
		const id = form.id!;
		const { bookId } = book;
		const user = auth.userId;
		const result = await deleteLog(id);
		if (!result.ok && result.error !== 'not_found') throw new Error(result.message);
		diary.drop(id);
		dialogs.logsRevision++;
		void auth.refreshProfile();
		close();
		keepReviewDraft(user, bookId, null);
		toasts.show('Removed from your diary');
	}
</script>

<Sheet title={form.id ? 'Edit your log' : form.reading ? 'Start reading' : 'Log a book'} onclose={dismiss} wide>
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<form
		id="log-form"
		bind:this={formEl}
		onsubmit={submit}
		onkeydown={(e) => {
			if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
				e.preventDefault();
				formEl?.requestSubmit();
			}
		}}
	>
		<div class="book">
			<div class="cover"><Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} eager /></div>
			<div>
				<div>
					<h3>{book.title}</h3>
					{#if book.bookAuthor}<p>{book.bookAuthor}</p>{/if}
				</div>
				<RatingInput bind:value={form.rating} />
			</div>
		</div>
		{#if restored}
			<p class="notice" role="status">This is the review you had not saved. <button type="button" class="link" onclick={startOver}>Start over</button></p>
		{:else if notice}<p class="notice" role="status">{notice}</p>{/if}

		<div class="segments" role="radiogroup" aria-label="Where you are with it">
			<label><input type="radio" name="state" checked={!form.reading} onchange={() => (form.reading = false)} />Finished</label>
			<label><input type="radio" name="state" checked={form.reading} onchange={() => (form.reading = true)} />Still reading</label>
		</div>

		<div class="dates">
			<label class="field">
				<span>Started</span>
				<input class="input" type="date" max={today()} bind:value={form.startDate} aria-invalid={field === 'startDate'} />
			</label>
			{#if form.reading}
				<div class="field">
					<span>On page</span>
					<div class="pages">
						<input class="input" type="number" inputmode="numeric" min="0" max={form.pageCount ?? 50000} aria-label="On page" aria-invalid={field === 'page'} bind:value={form.page} />
						<span>of</span>
						<input class="input" type="number" inputmode="numeric" min="1" max="50000" aria-label="Pages in the book" bind:value={form.pageCount} />
					</div>
				</div>
			{:else}
				<div class="field">
					<span><label for="log-finished">Finished</label></span>
					<input id="log-finished" class="input" type="date" min={form.startDate || undefined} max={today()} bind:value={form.endDate} aria-invalid={field === 'endDate'} />
				</div>
				<div class="split" role="group" aria-label="Set finish date">
					{#each [['Today', 0], ['Yesterday', 1]] as const as [label, n] (label)}
						<button type="button" aria-pressed={form.endDate === daysAgo(n)} disabled={Boolean(form.startDate && form.startDate > daysAgo(n))}
							onclick={() => (form.endDate = daysAgo(n))}>{label}</button>
					{/each}
				</div>
			{/if}
		</div>

		<label class="field">
			<span>{form.reading ? 'Notes so far' : 'Review'}</span>
			<textarea class="input" rows="5" maxlength={REVIEW_MAX} placeholder={form.reading ? 'First impressions' : 'What stayed with you?'} bind:value={form.review}></textarea>
			{#if form.review.length > REVIEW_MAX * 0.8}<p class="help">{(REVIEW_MAX - form.review.length).toLocaleString('en-GB')} characters left</p>{/if}
		</label>

		<div class="toggles">
			<button type="button" class="btn" aria-pressed={form.liked === true} onclick={() => (form.liked = form.liked ? null : true)}>
				<Heart size={15} fill={form.liked ? 'var(--heart)' : 'none'} color={form.liked ? 'var(--heart)' : 'currentColor'} />Loved it
			</button>
			<button type="button" class="btn" aria-pressed={form.reread} onclick={() => (form.reread = !form.reread)}>
				<RotateCcw size={15} />Reread
			</button>
			{#if form.review.trim()}<label class="spoilers"><input type="checkbox" bind:checked={form.spoilers} />Contains spoilers</label>{/if}
		</div>
		{#if error}<p class="alert" role="alert">{error}</p>{/if}
	</form>
	{#snippet footer()}
		{#if form.id}
			<button type="button" class="btn btn--quiet remove" onclick={() => (deleting = true)}><Trash2 size={15} />Delete</button>
		{/if}
		<button type="button" class="btn" onclick={dismiss}>Cancel</button>
		<button type="submit" form="log-form" class="btn btn--primary" title="Ctrl+Enter" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
	{/snippet}
</Sheet>

{#if deleting}
	<Confirm title="Delete this log?" body="Your rating and review of {book.title} will be gone for good." action="Delete" onconfirm={remove} onclose={() => (deleting = false)} />
{/if}

<style>
	form {
		display: grid;
		gap: 1rem;
	}
	.book {
		display: grid;
		grid-template-columns: 4.5rem minmax(0, 1fr);
		gap: 1rem;
		align-items: center;
	}
	.book p {
		font-size: 0.8125rem;
		color: var(--hint);
	}
	h3 {
		font-size: 1.125rem;
	}
	.notice {
		padding: 0.625rem 0.75rem;
		border-radius: 6px;
		background: var(--surf);
		font-size: 0.8125rem;
		color: var(--muted);
	}
	.toggles {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.toggles [aria-pressed='false'] {
		color: var(--hint);
	}
	.toggles [aria-pressed='true'] {
		border-color: var(--hint);
	}
	.spoilers {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.25rem;
		margin-left: 0.375rem;
		font-size: 0.8125rem;
		color: var(--muted);
	}
	.spoilers input {
		width: 1rem;
		height: 1rem;
		accent-color: var(--accent);
	}
	.segments {
		display: grid;
		grid-template-columns: 1fr 1fr;
		padding: 0.1875rem;
		border-radius: 8px;
		background: var(--surf);
	}
	.segments label {
		position: relative;
		display: grid;
		place-items: center;
		min-height: 2.125rem;
		border-radius: 6px;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.segments label:has(:checked) {
		background: var(--card);
		color: var(--ink);
		box-shadow: 0 0 0 1px var(--rule);
	}
	.segments label:has(:focus-visible) {
		outline: 1.5px solid var(--ink);
	}
	.segments input {
		position: absolute;
		opacity: 0;
	}
	.pages {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.pages input {
		padding-inline: 0.5rem;
		color: var(--ink);
		appearance: textfield;
	}
	.split {
		grid-column: 1 / -1;
		display: flex;
		justify-content: flex-end;
		margin-block: -0.5rem -0.75rem;
	}
	.split button {
		min-height: 2.25rem;
		padding-inline: 0.625rem;
		font: 500 0.75rem var(--ui);
		color: var(--hint);
	}
	.split button:disabled { opacity: 0.5; }
	.split button:is(:hover, [aria-pressed='true']) { color: var(--ink); text-decoration: underline; text-underline-offset: 0.25em; }
	.dates input { min-width: 0; }
	.dates {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 0.75rem;
	}
	textarea {
		min-height: 7rem;
		max-height: 22rem;
		field-sizing: content;
		font: 400 0.9375rem/1.6 var(--ss);
	}
	.remove {
		margin-right: auto;
		color: var(--danger);
	}
	@media (max-width: 480px) {
		.book { grid-template-columns: 3.25rem minmax(0, 1fr); row-gap: 0.5rem; }
		.book > div:last-child { display: contents; }
		.remove { padding-inline: 0.375rem; }
	}
	@media (pointer: coarse) {
		.segments label, .spoilers, .split button { min-height: 2.75rem; }
		.dates input[type="date"] { padding-inline: 0.375rem; }
	}
</style>
