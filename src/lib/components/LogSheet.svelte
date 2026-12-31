<script lang="ts">
	import { onMount } from 'svelte';
	import BookCheck from '@lucide/svelte/icons/book-check';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import Check from '@lucide/svelte/icons/check';
	import Heart from '@lucide/svelte/icons/heart';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import { getBook, resizeCover } from '$lib/api/books';
	import { errorMessage } from '$lib/api/errors';
	import { deleteLog, saveLog } from '$lib/api/mutations';
	import type { LogCard } from '$lib/api/schema';
	import { auth } from '$lib/api/auth.svelte';
	import { today } from '$lib/format';
	import { fromTitle } from '$lib/light';
	import { reviewHref } from '$lib/links';
	import { discardReviewDraft, keepReviewDraft, readReviewDraft } from '$lib/review-draft';
	import { drawAhead, share, type Sharing } from '$lib/share';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs, type LogTarget } from '$lib/stores/dialogs.svelte';
	import { light } from '$lib/stores/light.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { tint } from '$lib/stores/tint.svelte';
	import { swap } from '$lib/motion';
	import { buzz, spark } from '$lib/touch';
	import Eye from './Eye.svelte';
	import Confirm from './Confirm.svelte';
	import Cover from './Cover.svelte';
	import DateChip from './DateChip.svelte';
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
	const lit = $derived(tint.over({ mood: fromTitle(book.title), cover: resizeCover(book.coverUrl, 'M') ?? undefined, strength: 0.6, own: true }));
	const along = $derived(form.page && form.pageCount ? Math.min(1, form.page / form.pageCount) : 0);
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
		if (owner === auth.userId) keepReviewDraft(owner, book.bookId, reviewed && review.trim() ? { rating, liked, reread, review, spoilers } : null);
	});

	// "Page 40 of …": the catalogue usually knows.
	let asked = false;
	let manualCount = false;
	$effect(() => {
		if (!form.reading || form.pageCount || asked) return;
		asked = true;
		getBook(fetch, book.bookId)
			.then(({ pages }) => {
				if (dialogs.log === mine && !manualCount && !busy && form.reading && pages && pages <= 50000 && pages >= (form.page ?? 0)) form.pageCount ??= pages;
			})
			.catch(() => {});
	});

	const mine = dialogs.log;
	const owner = auth.userId;
	/** An answer may come after this was closed, and another book opened. */
	const close = () => dialogs.log === mine && (dialogs.log = null);

	function dismiss() {
		const { bookId } = book;
		const user = owner;
		const kept = reviewed && form.review.trim();
		const draft = readReviewDraft(user, bookId);
		close();
		if (owner === auth.userId && kept && draft?.review === form.review) {
			toasts.show('Your review is kept on this device', { mark: 'kept', action: { label: 'Discard', run: () => discardReviewDraft(user, bookId, draft) } });
		}
	}

	function startOver() {
		form = blank(existing ?? diary.of(book.bookId));
		restored = false;
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy || deleting || !owner || owner !== auth.userId) return;
		busy = true;
		error = field = notice = '';
		// Closing the sheet takes the prop away with it.
		const { bookId, title } = book;
		const submitted = JSON.stringify(form);
		const draft = readReviewDraft(owner, bookId);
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
			if (auth.userId !== user) return;
			if (result.ok) {
				const { offShelf, ...log } = result;
				const before = diary.of(bookId);
				diary.put(log);
				dialogs.logsRevision++;
				light.swell();
				void auth.refreshProfile();
				// Edits made during a slow save belong to the next revision.
				if (dialogs.log === mine && JSON.stringify(form) !== submitted) {
					form.id = log.id;
					pristine = JSON.stringify(blank(log));
					restored = false;
					notice = 'Saved. You have newer changes to save.';
					if (offShelf) shelf.took(bookId);
					return;
				}
				close();
				discardReviewDraft(user, bookId, draft);
				if (offShelf) shelf.took(bookId);
				const path = auth.username && reviewHref(auth.username, bookId);
				const finished = Boolean(log.endDate && !before?.endDate);
				const year = log.endDate?.slice(0, 4) ?? '';
				const read = diary.items.filter((l) => l.endDate?.startsWith(year)).length;
				const sharing: Sharing | null = path ? [path, title, Date.now()] : null;
				if (sharing) drawAhead(...sharing);
				const shared = sharing ? { label: 'Share', run: () => share(...sharing) } : undefined;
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
		if (busy || !form.id || !owner || owner !== auth.userId) return;
		const id = form.id;
		const { bookId } = book;
		const user = auth.userId;
		const draft = readReviewDraft(user, bookId);
		const result = await deleteLog(id);
		if (!result.ok && result.error !== 'not_found') throw new Error(result.message);
		if (auth.userId !== user) return;
		diary.drop(id);
		dialogs.logsRevision++;
		void auth.refreshProfile();
		close();
		discardReviewDraft(user, bookId, draft);
	}

	const formId = $props.id();
</script>

<Sheet title={form.id ? 'Edit your log' : form.reading ? 'Start reading' : 'Log a book'} onclose={dismiss} wide {lit}>
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<form
		id={formId} data-form="log-form"
		bind:this={formEl}
		onsubmit={submit}
		onkeydown={(e) => {
			if (!e.isComposing && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
				e.preventDefault();
				formEl?.requestSubmit();
			}
		}}
	>
		<div class="book">
			<div class="cover"><Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} author={book.bookAuthor} eager /></div>
			<div class="about">
				<h3>{book.title}</h3>
				{#if book.bookAuthor}<p>{book.bookAuthor}</p>{/if}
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

		<div class="when">
			{#if form.reading}
				<div class="line" in:swap>
					<span class="name">On page</span>
					<div class="pages">
						<input type="number" inputmode="numeric" min="0" max={form.pageCount ?? 50000} aria-label="On page" aria-invalid={field === 'page'} placeholder="0" bind:value={form.page} />
						<span>of</span>
						<input type="number" inputmode="numeric" min="1" max="50000" aria-label="Pages in the book" oninput={() => (manualCount = true)} placeholder="–" bind:value={form.pageCount} />
					</div>
					<div class="track" aria-hidden="true"><i class="flow" style:scale="{along} 1"></i></div>
				</div>
			{:else}
				<div class="line" in:swap role="group" aria-label="Set finish date">
					<span class="name">Finished</span>
					{#each [['Today', 0], ['Yesterday', 1]] as const as [label, n] (label)}
						<button type="button" class="chip" aria-pressed={form.endDate === daysAgo(n)} disabled={Boolean(form.startDate && form.startDate > daysAgo(n))}
							onclick={() => (form.endDate = daysAgo(n))}>{label}</button>
					{/each}
					<DateChip label="Finished" bind:value={form.endDate} empty="Other" chosen={Boolean(form.endDate) && form.endDate !== daysAgo(0) && form.endDate !== daysAgo(1)}
						min={form.startDate || undefined} max={today()} invalid={field === 'endDate'} />
				</div>
			{/if}
			<div class="line">
				<span class="name">Started</span>
				<DateChip label="Started" bind:value={form.startDate} max={(!form.reading && form.endDate) || today()} invalid={field === 'startDate'} />
				{#if form.startDate}<button type="button" class="iconbtn" aria-label="Clear the start date" in:swap onclick={() => (form.startDate = '')}><X size={14} /></button>{/if}
			</div>
		</div>

		<div class="words">
			<textarea rows="3" maxlength={REVIEW_MAX} aria-label={form.reading ? 'Notes so far' : 'Review'} placeholder={form.reading ? 'First impressions' : 'What stayed with you?'} bind:value={form.review}></textarea>
			{#if form.review.length > REVIEW_MAX * 0.8}<p class="left">{(REVIEW_MAX - form.review.length).toLocaleString('en-GB')} characters left</p>{/if}
			<div class="toggles">
				<button type="button" data-hue="heart" aria-pressed={form.liked === true} onclick={(e) => {
					form.liked = form.liked ? null : true;
					buzz(form.liked ? 'tap' : 'tick');
					if (form.liked) spark(e.currentTarget.querySelector('svg'), 'hearts');
				}}>
					<Heart size={15} fill={form.liked ? 'var(--heart)' : 'none'} color={form.liked ? 'var(--heart)' : 'currentColor'} />Loved it
				</button>
				<button type="button" data-hue="sky" aria-pressed={form.reread} onclick={() => (form.reread = !form.reread)}>
					<RotateCcw size={15} />Reread
				</button>
				{#if form.review.trim()}<button type="button" data-hue="indigo" aria-label="Contains spoilers" aria-pressed={form.spoilers} in:swap onclick={() => (form.spoilers = !form.spoilers)}><EyeOff size={15} />Spoilers</button>{/if}
			</div>
		</div>
		<Note of={error} />
	</form>
	{#snippet footer()}
		{#if form.id}
			<button type="button" class="iconbtn remove" aria-label="Delete" title="Delete" disabled={busy} onclick={() => (deleting = true)}><Trash2 size={17} /></button>
		{/if}
		<button type="submit" form={formId} class="btn btn--primary save" title="Ctrl+Enter" disabled={busy}>{#if busy}<Eye open={1} from={0} mood="reading" size={16} />{:else}<Check size={16} strokeWidth={2.4} />{/if}{busy ? 'Saving…' : 'Save'}</button>
	{/snippet}
</Sheet>

{#if deleting}
	<Confirm title="Delete this log?" body="Your rating and review of {book.title} will be gone for good." action="Delete" onconfirm={remove} onclose={() => (deleting = false)} />
{/if}

<style>
	form {
		display: grid;
		gap: 0.875rem;
	}
	.book {
		display: grid;
		grid-template-columns: 5rem minmax(0, 1fr);
		gap: 1rem;
		align-items: center;
	}
	/* It lies on the sheet with its own colour under it. */
	.cover {
		rotate: -1.5deg;
		filter: drop-shadow(0 4px 6px rgb(0 0 0 / 0.25));
	}
	.about p {
		margin-top: 0.125rem;
		font-size: 0.875rem;
		color: var(--muted);
	}
	h3 {
		font-size: 1.375rem;
		line-height: 1.12;
		text-wrap: balance;
	}
	/* One pill slides between the two answers. */
	.state {
		position: relative;
		display: grid;
		grid-template-columns: 1fr 1fr;
		padding: 0.1875rem;
		border-radius: 99px;
		background: var(--btn);
	}
	.state::before {
		content: '';
		position: absolute;
		inset: 0.1875rem 50% 0.1875rem 0.1875rem;
		border-radius: 99px;
		background: var(--chosen);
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
	.when {
		display: grid;
		gap: 0.5rem;
	}
	.line {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.375rem;
		min-height: 2.25rem;
	}
	.name {
		width: 4rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.line .iconbtn {
		width: 2rem;
		height: 2rem;
	}
	.chip {
		min-height: 2.25rem;
		padding-inline: 0.8125rem;
		border-radius: 99px;
		background: var(--btn);
		font: 500 0.8125rem/1 var(--ui);
		color: var(--muted);
		transition: background-color 0.2s, color 0.2s, scale 0.25s var(--spring);
	}
	.chip:active:not(:disabled) {
		scale: 0.95;
	}
	.chip:disabled {
		opacity: 0.4;
	}
	.chip[aria-pressed='true'] {
		background: var(--ink);
		color: var(--bg);
	}
	.pages {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.pages input {
		width: 4.25rem;
		min-height: 2.25rem;
		padding-inline: 0.5rem;
		border-radius: 99px;
		background: var(--btn);
		font: 520 0.875rem/1 var(--ui);
		font-variant-numeric: tabular-nums;
		text-align: center;
		color: var(--ink);
		appearance: textfield;
	}
	.pages input::-webkit-inner-spin-button {
		appearance: none;
	}
	.pages input:focus {
		outline: 1.5px solid var(--ink);
	}
	.pages input[aria-invalid='true'] {
		outline: 1.5px solid var(--danger);
	}
	/* How far through, as it is typed. */
	.track {
		flex: 1;
		min-width: 2.5rem;
		height: 3px;
		margin-left: 0.5rem;
		border-radius: 2px;
		background: var(--btn);
		overflow: hidden;
	}
	.track i {
		display: block;
		height: 100%;
		--from: var(--sky);
		--to: var(--lilac);
		transform-origin: 0;
		transition: scale 0.5s var(--ease);
	}
	/* What one has to say, and what goes with it, on one sheet of paper. */
	.words {
		border-radius: 1.125rem;
		background: var(--btn);
		transition: background-color 0.25s;
	}
	.words:has(textarea:focus) {
		background: var(--btn-over);
	}
	textarea {
		display: block;
		width: 100%;
		min-height: 5.25rem;
		max-height: 16rem;
		padding: 0.75rem 1rem 0.25rem;
		field-sizing: content;
		resize: none;
		background: none;
		outline: none;
		font: 400 1.0625rem/1.5 var(--text);
	}
	.left {
		padding-inline: 1rem;
		font-size: 0.75rem;
		color: var(--hint);
	}
	.toggles {
		display: flex;
		flex-wrap: wrap;
		gap: 0.125rem;
		padding: 0.25rem 0.375rem 0.375rem;
	}
	.toggles button {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2.125rem;
		padding-inline: 0.6875rem;
		border-radius: 99px;
		font: 500 0.8125rem/1 var(--ui);
		color: var(--hint);
		transition: background-color 0.25s, color 0.25s, scale 0.25s var(--spring);
	}
	.toggles button:active {
		scale: 0.94;
	}
	.toggles [aria-pressed='true'] {
		background: var(--tint);
		color: var(--hue);
	}
	.toggles [data-hue='heart'][aria-pressed='true'] {
		color: var(--ink);
	}
	.toggles :global(svg) {
		transition: scale 0.35s var(--spring);
	}
	.toggles [aria-pressed='true'] :global(svg) {
		scale: 1.1;
	}
	.toggles [data-hue='sky'][aria-pressed='true'] :global(svg) {
		rotate: -360deg;
		transition: rotate 0.6s var(--ease);
	}
	.remove {
		margin-right: auto;
		color: var(--danger);
	}
	.save {
		min-width: 8rem;
	}
	@media (hover: hover) {
		.chip:hover:not(:disabled, [aria-pressed='true']),
		.toggles button:hover:not([aria-pressed='true']) {
			background: var(--btn-over);
			color: var(--ink);
		}
		.remove:hover:not(:disabled) {
			background: var(--danger-bg);
			color: var(--danger);
		}
	}
	@media (max-width: 480px) {
		.name { width: 3.5rem; }
		.save { flex: 1; }
	}
	@media (max-width: 349px) {
		.name { width: 100%; margin-bottom: -0.25rem; }
	}
	@media (pointer: coarse) {
		.state label,
		.toggles button { min-height: 2.5rem; }
	}
</style>
