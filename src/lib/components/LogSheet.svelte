<script lang="ts">
	import { onMount } from 'svelte';
	import BookCheck from '@lucide/svelte/icons/book-check';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import EyeOff from '@lucide/svelte/icons/eye-off';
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
	import { light } from '$lib/stores/light.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { swap, unfold } from '$lib/motion';
	import { buzz, spark } from '$lib/touch';
	import Eye from './Eye.svelte';
	import Confirm from './Confirm.svelte';
	import Cover from './Cover.svelte';
	import Note from './Note.svelte';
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
		if (kept) toasts.show('Your review is kept on this device', { mark: 'kept', action: { label: 'Discard', run: () => keepReviewDraft(user, bookId, null) } });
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
				const before = diary.of(bookId);
				diary.put(log);
				dialogs.logsRevision++;
				light.swell();
				void auth.refreshProfile();
				close();
				keepReviewDraft(user, bookId, null);
				if (offShelf) shelf.took(bookId);
				const path = auth.username && reviewHref(auth.username, bookId);
				const finished = Boolean(log.endDate && !before?.endDate);
				const year = log.endDate?.slice(0, 4) ?? '';
				const read = diary.items.filter((l) => l.endDate?.startsWith(year)).length;
				const shared = path ? { label: 'Share', run: () => void share(path, title) } : undefined;
				if (finished && diary.status === 'ready' && social.goals[Number(year)] === read) toasts.show(`That makes ${read}. You met your goal for ${year}.`, { mark: 'goal', spark: 'scraps', action: shared });
				else if (offShelf) toasts.show('Saved to your diary, and off your shelf', { mark: 'book', spark: finished ? 'glints' : undefined, action: { label: 'Put it back', run: () => void shelf.add(offShelf) } });
				else toasts.show('Saved to your diary', { mark: 'book', spark: finished ? 'glints' : undefined, action: shared });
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
		toasts.show('Removed from your diary', { mark: 'gone' });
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
		<Note tone={restored ? 'warn' : 'info'} of={restored ? 'This is the review you had not saved.' : notice}>
			{#if restored}<button type="button" class="link" onclick={startOver}>Start over</button>{/if}
		</Note>

		<div class={['state', { reading: form.reading }]} role="radiogroup" aria-label="Where you are with it">
			<label><input type="radio" name="state" checked={!form.reading} onchange={() => (form.reading = false)} /><BookCheck size={15} />Finished</label>
			<label><input type="radio" name="state" checked={form.reading} onchange={() => (form.reading = true)} /><BookOpen size={15} />Still reading</label>
		</div>

		<div class="dates">
			<label class="field">
				<span>Started</span>
				<input class="input" type="date" max={today()} bind:value={form.startDate} aria-invalid={field === 'startDate'} />
			</label>
			{#if form.reading}
				<div class="field" in:swap>
					<span>On page</span>
					<div class="pages">
						<input class="input" type="number" inputmode="numeric" min="0" max={form.pageCount ?? 50000} aria-label="On page" aria-invalid={field === 'page'} bind:value={form.page} />
						<span>of</span>
						<input class="input" type="number" inputmode="numeric" min="1" max="50000" aria-label="Pages in the book" bind:value={form.pageCount} />
					</div>
				</div>
			{:else}
				<div class="field" in:swap>
					<span><label for="log-finished">Finished</label></span>
					<input id="log-finished" class="input" type="date" min={form.startDate || undefined} max={today()} bind:value={form.endDate} aria-invalid={field === 'endDate'} />
				</div>
				<div class="split" role="group" transition:unfold aria-label="Set finish date">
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
			<button type="button" class="btn" data-hue="rose" aria-pressed={form.liked === true} onclick={(e) => {
				form.liked = form.liked ? null : true;
				buzz(form.liked ? 'tap' : 'tick');
				if (form.liked) spark(e.currentTarget.querySelector('svg'), 'hearts');
			}}>
				<Heart size={15} fill={form.liked ? 'var(--heart)' : 'none'} color={form.liked ? 'var(--heart)' : 'currentColor'} />Loved it
			</button>
			<button type="button" class="btn" data-hue="sky" aria-pressed={form.reread} onclick={() => (form.reread = !form.reread)}>
				<RotateCcw size={15} />Reread
			</button>
			{#if form.review.trim()}<button type="button" class="btn" data-hue="apricot" aria-pressed={form.spoilers} in:swap onclick={() => (form.spoilers = !form.spoilers)}><EyeOff size={15} />Contains spoilers</button>{/if}
		</div>
		<Note of={error} />
	</form>
	{#snippet footer()}
		{#if form.id}
			<button type="button" class="btn btn--quiet remove" onclick={() => (deleting = true)}><Trash2 size={15} />Delete</button>
		{/if}
		<button type="button" class="btn" onclick={dismiss}>Cancel</button>
		<button type="submit" form="log-form" class="btn btn--primary" title="Ctrl+Enter" disabled={busy}>{#if busy}<Eye open={1} from={0} mood="reading" size={16} />{/if}{busy ? 'Saving…' : 'Save'}</button>
	{/snippet}
</Sheet>

{#if deleting}
	<Confirm title="Delete this log?" body="Your rating and review of {book.title} will be gone for good." action="Delete" onconfirm={remove} onclose={() => (deleting = false)} />
{/if}

<style>
	form {
		display: grid;
		gap: 1.25rem;
	}
	.book {
		display: grid;
		grid-template-columns: 5.5rem minmax(0, 1fr);
		gap: 1.25rem;
		align-items: center;
	}
	.book p {
		margin-top: 0.125rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	h3 {
		font-size: 1.4375rem;
		line-height: 1.15;
	}
	.toggles {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.toggles .btn {
		color: var(--muted);
	}
	.toggles [aria-pressed='true'] {
		background: var(--tint);
		color: var(--hue);
	}
	.toggles [aria-pressed='true'] :global(svg) {
		scale: 1.1;
		filter: drop-shadow(0 0 5px color-mix(in srgb, var(--hue) 55%, transparent));
	}
	.toggles :global(svg) {
		transition: scale 0.35s var(--spring);
	}
	.toggles [data-hue='sky'][aria-pressed='true'] :global(svg) {
		rotate: -360deg;
		transition: rotate 0.6s var(--ease);
	}
	/* One pill slides between the two answers. */
	.state {
		position: relative;
		display: grid;
		grid-template-columns: 1fr 1fr;
		padding: 0.25rem;
		border-radius: 99px;
		background: var(--surf);
	}
	.state::before {
		content: '';
		position: absolute;
		inset: 0.25rem 50% 0.25rem 0.25rem;
		border-radius: 99px;
		background: var(--raised);
		transition: translate 0.35s var(--ease);
	}
	.state.reading::before {
		translate: 100%;
	}
	.state label {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4375rem;
		min-height: 2.25rem;
		border-radius: 99px;
		font: 520 0.875rem var(--ui);
		color: var(--hint);
		cursor: pointer;
		transition: color 0.25s;
	}
	.state label:has(:checked) {
		color: var(--ink);
	}
	.state label:has(:focus-visible) {
		outline: 1.5px solid var(--ink);
	}
	.state input {
		position: absolute;
		opacity: 0;
	}
	.pages {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.pages input {
		padding-inline: 0.625rem;
		color: var(--ink);
		appearance: textfield;
	}
	.split {
		grid-column: 1 / -1;
		display: flex;
		justify-content: flex-end;
		gap: 0.25rem;
		margin-block: -0.25rem -0.5rem;
	}
	.split button {
		min-height: 2rem;
		padding-inline: 0.75rem;
		border-radius: 99px;
		font: 500 0.8125rem var(--ui);
		color: var(--hint);
		transition: background-color 0.2s, color 0.2s;
	}
	.split button:disabled {
		opacity: 0.5;
	}
	.split button:hover:not(:disabled) {
		color: var(--ink);
	}
	.split button[aria-pressed='true'] {
		background: var(--surf);
		color: var(--ink);
	}
	.dates input {
		min-width: 0;
	}
	.dates {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 0.75rem;
	}
	textarea {
		min-height: 8rem;
		max-height: 22rem;
		field-sizing: content;
		font: 400 1.0625rem/1.55 var(--text);
	}
	.remove {
		margin-right: auto;
		color: var(--danger);
	}
	@media (max-width: 480px) {
		.book {
			grid-template-columns: 4rem minmax(0, 1fr);
			gap: 0.75rem 1rem;
		}
		.book > div:last-child {
			display: contents;
		}
		.remove {
			padding-inline: 0.5rem;
		}
	}
	@media (pointer: coarse) {
		.state label,
		.split button {
			min-height: 2.75rem;
		}
		.dates input[type='date'] {
			padding-inline: 0.5rem;
		}
	}
</style>
