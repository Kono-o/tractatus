<script lang="ts">
	import LibraryNav from '$lib/components/LibraryNav.svelte';
	import { onMount } from 'svelte';
	import Sliders from '@lucide/svelte/icons/sliders-horizontal';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import Plus from '@lucide/svelte/icons/plus';
	import LogMarks from '$lib/components/LogMarks.svelte';
	import Rows3 from '@lucide/svelte/icons/rows-3';
	import { auth } from '$lib/api/auth.svelte';
	import { fold, resizeCover } from '$lib/api/books';
	import type { OwnLog } from '$lib/api/schema';
	import { count, monthYear } from '$lib/format';
	import { bookHref } from '$lib/links';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import GoalCard from '$lib/components/GoalCard.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import ReadingCalendar from '$lib/components/ReadingCalendar.svelte';
	import ReadingCard from '$lib/components/ReadingCard.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';


	$effect(() => void diary.need(auth.userId));
	let selectedYear = $state('all');
	let monthFilter = $state(0);
	let filter = $state('');
	let showStats = $state(false);
	let filtering = $state(false);
	let kind = $state('All');
	const narrowed = $derived(kind !== 'All' || !!filter.trim());
	function clearFilters() {
		filter = '';
		kind = 'All';
	}
	let view = $state<'rows' | 'covers'>('rows');
	const VIEW = 'tractatus:diary-view';
	onMount(() => {
		if (localStorage.getItem(VIEW) === 'covers') view = 'covers';
	});
	function show(next: typeof view) {
		view = next;
		localStorage.setItem(VIEW, next);
	}

	const all = $derived(diary.items);
	const finished = $derived(all.filter((l) => l.endDate).sort((a, b) => b.endDate!.localeCompare(a.endDate!) || b.createdAt.localeCompare(a.createdAt)));
	const years = $derived([...new Set(finished.map((l) => l.endDate!.slice(0, 4)))]);
	const year = $derived(years.includes(selectedYear) ? selectedYear : 'all');
	const inYear = $derived(year === 'all' ? finished : finished.filter((l) => l.endDate!.startsWith(year)));
	$effect(() => {
		if (monthFilter && !inYear.some((log) => Number(log.endDate!.slice(5, 7)) === monthFilter)) monthFilter = 0;
	});
	const inMonth = $derived(monthFilter ? inYear.filter((l) => Number(l.endDate!.slice(5, 7)) === monthFilter) : inYear);
	const shown = $derived.by(() => {
		if (!narrowed) return inMonth;
		const words = fold(filter).split(' ').filter(Boolean);
		return inMonth.filter((log) => {
			if (kind === 'Loved' && !log.liked) return false;
			if (kind === 'Reviewed' && !log.review?.trim()) return false;
			if (kind === 'Rereads' && !log.reread) return false;
			if (!words.length) return true;
			const text = fold(`${log.title} ${log.bookAuthor ?? ''} ${log.review ?? ''}`);
			return words.every((word) => text.includes(word));
		});
	});
	const months = $derived([...Map.groupBy(shown, (l) => l.endDate!.slice(0, 7))]);

	const thisYear = String(new Date().getFullYear());
	const stats = $derived.by(() => {
		const rated = inMonth.filter((l) => l.rating);
		const mean = rated.reduce((sum, l) => sum + l.rating!, 0) / rated.length;
		const pages = inMonth.reduce((sum, l) => sum + (l.pageCount ?? 0), 0);
		return [
			{ label: 'Finished', value: String(inMonth.length) },
			pages ? { label: 'Pages', value: pages.toLocaleString('en-GB') }
				: { label: 'Reviews', value: String(inMonth.filter((l) => l.review?.trim()).length) },
			{ label: 'Average', value: rated.length ? mean.toFixed(1) : '–' },
			{ label: 'Loved', value: String(inMonth.filter((l) => l.liked).length) }
		];
	});

</script>

<Meta title="Diary" description="Everything you have read." noindex />

{#snippet row(log: OwnLog)}
	<li>
		<time class="day" datetime={log.endDate!}>{log.endDate!.slice(8)}</time>
		<a class="cover" href={bookHref(log.bookId)} aria-label="About {log.title}"><Cover src={resizeCover(log.coverUrl, 'M')} title={log.title} /></a>
		<div class="book">
			<h3><button type="button" onclick={() => dialogs.editLog(log, log)}>{log.title}</button></h3>
			{#if log.bookAuthor}<p>{log.bookAuthor}</p>{/if}
			<LogMarks {log} />
		</div>
		<p class="review">{log.spoilers ? 'Contains spoilers' : log.review ?? ''}</p>
	</li>
{/snippet}

<SignInGate title="Your diary" reason="Sign in to keep a record of what you read.">
	<div class="shell library-page">
		<LibraryNav />
		<header class="pagehead head">
			<h1>Diary</h1>
			<button type="button" class="btn btn--primary" onclick={() => dialogs.pickAndLog(auth.signedIn)}><Plus size={15} />Log a book</button>
		</header>

		{#if diary.status === 'failed'}
			<LoadError message={diary.error} retry={() => diary.need(auth.userId, true)} />
		{:else if diary.status !== 'ready'}
			<Skeleton rows={6} />
		{:else if !all.length}
			<Empty title="No entries yet" body="Finished something? Find it, rate it, and it goes here.">
				<button type="button" class="btn" onclick={() => dialogs.pickAndLog(true, true)}>Start reading</button>
				<a class="btn btn--quiet" href="/settings#import">Import from Goodreads</a>
			</Empty>
		{:else}
			{#if diary.reading.length}
				<section aria-label="Reading now">
					<h2 class="section-title">Reading now</h2>
					<div class="reading">{#each diary.reading as log (log.id)}<ReadingCard {log} />{/each}</div>
				</section>
			{/if}
			{#if finished.length}
				<div class="bar">
					<div class="tabs" role="group" aria-label="Year">
						{#each ['all', ...years] as y (y)}
							<button type="button" aria-label={y === 'all' ? 'All years' : undefined} aria-current={year === y ? 'true' : undefined} onclick={() => { selectedYear = y; monthFilter = 0; }}>{y === 'all' ? 'All' : y}</button>
						{/each}
					</div>
					<div class="views">
						<button type="button" class="stat-toggle" aria-expanded={showStats} onclick={() => (showStats = !showStats)}>Stats</button>
						<button type="button" class="iconbtn" aria-label="Filter entries" aria-expanded={filtering} onclick={() => (filtering = !filtering)}><Sliders size={16} /></button>
						{#if view === 'rows'}
							<button type="button" class="iconbtn" aria-label="Show covers" title="Show covers" onclick={() => show('covers')}><LayoutGrid size={16} /></button>
						{:else}
							<button type="button" class="iconbtn" aria-label="Show as a list" title="Show as a list" onclick={() => show('rows')}><Rows3 size={16} /></button>
						{/if}
					</div>
				</div>
				{#if filtering}
					<div class="filters">
						<input class="input" type="search" placeholder="Title, author or review" aria-label="Filter your diary" bind:value={filter} />
						<div role="group" aria-label="Entry type">
							{#each ['All', 'Loved', 'Reviewed', 'Rereads'] as option (option)}
								<button type="button" aria-pressed={kind === option} onclick={() => (kind = option)}>{option}</button>
							{/each}
						</div>
					</div>
				{/if}
				{#if narrowed || (monthFilter && !showStats)}
					<div class="results">
						<span aria-live="polite">{count(shown.length, 'book')}{kind !== 'All' ? ' · ' + kind : ''}{filter.trim() ? ' · ' + filter.trim() : ''}</span>
						<button type="button" class="link" onclick={() => { clearFilters(); monthFilter = 0; }}>Clear filters</button>
					</div>
				{/if}
			{/if}
			{#if !finished.length || showStats}
				<section aria-label="Reading goal">
					<h2 class="section-title">{thisYear} reading goal</h2>
					<GoalCard done={finished.filter((l) => l.endDate!.startsWith(thisYear)).length} year={Number(thisYear)} />
				</section>
			{/if}

			{#if showStats && finished.length}
				<div class="figures">
					<dl>
						{#each stats as { label, value } (label)}<div><dt>{label}</dt><dd>{value}</dd></div>{/each}
					</dl>
					<div><ReadingCalendar logs={inYear} bind:month={monthFilter} /></div>
				</div>
			{/if}
			{#each months as [month, entries] (month)}
				<section class="month">
					<h2 class="section-title">{monthYear(`${month}-01`)} <span>{count(entries.length, 'book')}</span></h2>
					{#if view === 'rows'}
						<ul class="rows">{#each entries as log (log.id)}{@render row(log)}{/each}</ul>
					{:else}
						<ul class="covers">
							{#each entries as log (log.id)}
								<li>
									<button type="button" aria-label="{log.title}{log.rating ? `, ${log.rating} stars` : ''}" title={log.title} onclick={() => dialogs.editLog(log, log)}><Cover src={resizeCover(log.coverUrl, 'M')} title={log.title} author={log.bookAuthor} /></button>
									<LogMarks {log} compact />
								</li>
							{/each}
						</ul>
					{/if}
				</section>
			{:else}
				{#if narrowed}<Empty title="No matching entries" body="Try another title or clear the filters." />{/if}
			{/each}
		{/if}
	</div>
</SignInGate>

<style>
	section[aria-label="Reading goal"] { margin-top: 1rem; }
	.reading { margin-bottom: 1.25rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr)); }
	.filters, .results, .filters div { display: flex; align-items: center; justify-content: space-between; }
	.filters, .results { gap: 0.5rem; flex-wrap: wrap; padding-block: 0.625rem; border-bottom: 1px solid var(--rule); }
	.filters .input { max-width: 24rem; }
	.filters div { flex: 1; max-width: 24rem; }
	.filters button, .stat-toggle, .results { font-size: 0.8125rem; color: var(--muted); }
	.filters button, .stat-toggle, .results button { min-height: 44px; padding-inline: 0.375rem; }
	.filters button[aria-pressed="true"] { color: var(--ink); text-decoration: underline; text-underline-offset: 0.375rem; }
	.results span { overflow-wrap: anywhere; }
	.results button { color: var(--ink); }
	.views button { min-width: 44px; min-height: 44px; border-radius: var(--radius); }
	.views [aria-expanded="true"] { background: var(--surf); color: var(--ink); }
	.reading {
		display: grid;
		gap: 1.25rem;
		padding-top: 1rem;
	}
	.figures {
		display: grid;
		gap: 1rem;
		padding-top: 1rem;
		border-bottom: 1px solid var(--rule);
	}
	dl {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		align-self: center;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		border-bottom: 1px solid var(--rule);
	}
	.bar .tabs {
		border: 0;
		min-width: 0;
	}
	.views {
		display: flex;
		align-items: center;
		gap: 0.125rem;
		margin-left: auto;
	}
	.covers {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(4.75rem, 1fr));
		gap: 1rem 0.875rem;
		padding-top: 1rem;
	}
	.covers button {
		display: block;
		width: 100%;
	}
	dl div {
		display: flex;
		flex-direction: column-reverse;
		align-items: center;
		text-align: center;
	}
	dl div + div { border-left: 1px solid var(--rule); }
	dt {
		font-size: 0.75rem;
		color: var(--hint);
	}
	dd {
		font: 400 clamp(1.375rem, 3vw, 2rem)/1.2 var(--dm);
	}
	.covers button { margin-bottom: 0.5rem; }
	.month h2 {
		background: var(--surf);
		padding: 0.4375rem 0.75rem;
		border-bottom: none;
	}
	.month + .month { margin-top: 0.5rem; }
	.section-title span {
		letter-spacing: 0;
		text-transform: none;
		font-weight: 400;
	}
	.rows li {
		position: relative;
		display: grid;
		grid-template-columns: 2.625rem 2.125rem minmax(0, 1fr);
		gap: 0.875rem;
		align-items: center;
		padding-block: 0.625rem;
		border: 0;
	}
	/* The rule starts under the title, so the dates read as one column. */
	.rows li + li::before {
		content: '';
		position: absolute;
		inset: 0 0 auto 6.5rem;
		border-top: 1px solid var(--rule);
	}
	.day {
		font: 400 1.0625rem var(--dm);
		color: var(--hint);
		display: grid;
		place-items: center;
		height: 2.75rem;
		border: 1px solid var(--feed-rule);
		border-radius: 5px;
	}
	h3 {
		font-size: 1rem;
	}
	h3 button {
		text-align: left;
		overflow-wrap: anywhere;
	}
	h3 button::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.rows li:hover h3 {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
		text-decoration-color: var(--hint);
	}
	.cover {
		position: relative;
		z-index: 1;
	}
	.book p {
		font-size: 0.75rem;
		color: var(--hint);
	}
	.review {
		display: none;
	}
	.book { display: grid; gap: 0.1875rem; }
	@media (max-width: 599px) {
		.month h2 { margin-inline: calc(-1 * var(--pad)); padding-inline: var(--pad); }
		.library-page .head { padding-block: 0.625rem; }
		.head > button { display: none; }
		.rows li { grid-template-columns: 2.75rem 2.5rem minmax(0, 1fr); gap: 0.75rem; }
		.rows li + li::before { left: 6.75rem; right: calc(-1 * var(--pad)); }
		.book p { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
		.bar .tabs { gap: 0.875rem; }
		.views { gap: 0; margin-right: -0.75rem; }
	}
	@media (min-width: 600px) {
		.book { grid-template-columns: minmax(0, 1fr) 9rem; column-gap: 1.5rem; align-items: center; }
		.book p { grid-column: 1; }
		.book :global(.marks) { grid-column: 2; grid-row: 1 / 3; }
	}
	@media (min-width: 900px) {
		.figures { grid-template-columns: 2fr 3fr; }
		.covers {
			grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
			gap: 1.5rem 1.25rem;
		}
		.rows li {
			grid-template-columns: 2.875rem 2.75rem minmax(0, 3fr) minmax(0, 2fr);
			gap: 1.25rem;
		}
		.rows li + li::before { left: 8.125rem; }
		.review {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			overflow: hidden;
			font: 400 0.875rem/1.5 var(--ss);
			color: var(--muted);
		}
	}
</style>
