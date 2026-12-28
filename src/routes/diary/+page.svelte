<script lang="ts">
	import { onMount } from 'svelte';
	import Sliders from '@lucide/svelte/icons/sliders-horizontal';
	import LibraryBig from '@lucide/svelte/icons/library-big';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import ChartNoAxesColumn from '@lucide/svelte/icons/chart-no-axes-column';
	import Shelf from '$lib/components/Shelf.svelte';
	import LogMarks from '$lib/components/LogMarks.svelte';
	import Rows3 from '@lucide/svelte/icons/rows-3';
	import AlignLeft from '@lucide/svelte/icons/align-left';
	import BookDown from '@lucide/svelte/icons/book-down';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import Heart from '@lucide/svelte/icons/heart';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import X from '@lucide/svelte/icons/x';
	import { auth } from '$lib/api/auth.svelte';
	import { fold, resizeCover } from '$lib/api/books';
	import type { OwnLog } from '$lib/api/schema';
	import { count, monthYear } from '$lib/format';
	import { bookHref } from '$lib/links';
	import { turned, unfold } from '$lib/motion';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Digits from '$lib/components/Digits.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import GoalCard from '$lib/components/GoalCard.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Ratings from '$lib/components/Ratings.svelte';
	import YearPiles from '$lib/components/YearPiles.svelte';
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
	let view = $state<keyof typeof VIEWS>('rows');
	/** The one that shows its front among the others. */
	const favourite = (entries: OwnLog[]) => entries.reduce((best, log) => ((log.rating ?? 0) + Number(log.liked) > (best.rating ?? 0) + Number(best.liked) ? log : best));
	/** What the button beside it shows next. */
	const VIEWS = {
		rows: { next: 'covers', label: 'Show covers', icon: LayoutGrid },
		covers: { next: 'spines', label: 'Show on shelves', icon: LibraryBig },
		spines: { next: 'rows', label: 'Show as a list', icon: Rows3 }
	} as const;
	const VIEW = 'tractatus:diary-view';
	onMount(() => {
		const kept = localStorage.getItem(VIEW);
		if (kept && kept in VIEWS) view = kept as typeof view;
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
		const pages = inMonth.reduce((sum, l) => sum + (l.pageCount ?? 0), 0);
		return [
			{ label: 'Finished', value: String(inMonth.length) },
			pages ? { label: 'Pages', value: pages.toLocaleString('en-GB') }
				: { label: 'Reviews', value: String(inMonth.filter((l) => l.review?.trim()).length) },
			{ label: 'Loved', value: String(inMonth.filter((l) => l.liked).length) },
			{ label: 'Rereads', value: String(inMonth.filter((l) => l.reread).length) }
		];
	});
	const ratings = $derived.by(() => {
		const rated = inMonth.flatMap((l) => (l.rating ? [l.rating] : []));
		return {
			ratings: rated.length,
			average: rated.reduce((sum, r) => sum + r, 0) / (rated.length || 1),
			distribution: Array.from({ length: 10 }, (_, slot) => rated.filter((r) => r * 2 === slot + 1).length)
		};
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
		<p class="review">{#if log.spoilers}<EyeOff size={14} />Contains spoilers{:else}{log.review ?? ''}{/if}</p>
	</li>
{/snippet}

<SignInGate title="Your diary" reason="Sign in to keep a record of what you read.">
	<div class="shell library-page">
		<header class="pagehead head">
			<h1>Diary</h1>
		</header>

		{#if diary.status === 'failed'}
			<LoadError message={diary.error} retry={() => diary.need(auth.userId, true)} />
		{:else if diary.status !== 'ready'}
			<Skeleton kind="reviews" rows={6} />
		{:else if !all.length}
			<Empty title="No entries yet" body="Finished something? Find it, rate it, and it goes here.">
				<button type="button" class="btn" onclick={() => dialogs.pickAndLog(true, true)}><BookOpen size={15} />Start reading</button>
				<a class="btn btn--quiet" href="/settings#import"><BookDown size={15} />Import from Goodreads</a>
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
						<button type="button" class="stat-toggle" aria-expanded={showStats} onclick={() => (showStats = !showStats)}><ChartNoAxesColumn size={16} />Stats</button>
						<button type="button" class="iconbtn" aria-label="Filter entries" aria-expanded={filtering} onclick={() => (filtering = !filtering)}><Sliders size={16} /></button>
						{const { next, label, icon: Icon } = $derived(VIEWS[view])}
						<button type="button" class="iconbtn" aria-label={label} title={label} onclick={() => show(next)}><Icon size={16} /></button>
					</div>
				</div>
				{#if filtering}
					<div class="filters" transition:unfold>
						<input class="input" type="search" placeholder="Title, author or review" aria-label="Filter your diary" bind:value={filter} />
						<div class="chips" role="group" aria-label="Entry type">
							{#each ['All', 'Loved', 'Reviewed', 'Rereads'] as option (option)}
								<button type="button" aria-pressed={kind === option} onclick={() => (kind = option)}>{#if option === 'Loved'}<Heart size={13} />{:else if option === 'Reviewed'}<AlignLeft size={13} />{:else if option === 'Rereads'}<RotateCcw size={13} />{/if}{option}</button>
							{/each}
						</div>
					</div>
				{/if}
				{#if narrowed || (monthFilter && !showStats)}
					<div class="results" transition:unfold>
						<span aria-live="polite">{count(shown.length, 'book')}{kind !== 'All' ? `, ${kind.toLowerCase()}` : ''}{filter.trim() ? ` matching “${filter.trim()}”` : ''}</span>
						<button type="button" class="link" onclick={() => { clearFilters(); monthFilter = 0; }}><X size={13} />Clear filters</button>
					</div>
				{/if}
			{/if}
			{#if !finished.length || showStats}
				<section class="panel" aria-label="Reading goal" transition:unfold>
					<GoalCard books={finished.filter((l) => l.endDate!.startsWith(thisYear)).toReversed()} year={Number(thisYear)} />
				</section>
			{/if}

			{#if showStats && finished.length}
				<div class="figures" transition:unfold>
					<section class="panel wide" aria-label="Months"><YearPiles logs={inYear} bind:month={monthFilter} /></section>
					<section class="panel" aria-label="Figures">
						<dl>
							{#each stats as { label, value } (label)}<div><dt>{label}</dt><dd><Digits of={value} /></dd></div>{/each}
						</dl>
					</section>
					{#if ratings.ratings}<section class="panel" aria-label="Ratings"><Ratings stats={ratings} /></section>{/if}
					<a class="btn wide" href="/stats{year === 'all' ? '?year=all' : year === thisYear ? '' : `?year=${year}`}"><ChartNoAxesColumn size={15} />All stats</a>
				</div>
			{/if}
			<div class={{ standing: view === 'spines' }} {@attach turned(() => ['all', ...years].indexOf(year))} {@attach turned(() => view + kind)}>
			{#each months as [month, entries] (month)}
				<section class="month">
					<h2 class="section-title">{monthYear(`${month}-01`)} <span>{count(entries.length, 'book')}</span></h2>
					{#if view === 'rows'}
						<ul class="rows">{#each entries as log (log.id)}{@render row(log)}{/each}</ul>
					{:else if view === 'spines'}
						<div class="spines"><Shelf books={entries} faced={(log) => log === favourite(entries)} high={150} gap={22} lasts={700} delay={60} onpick={(log) => dialogs.editLog(log, log)} /></div>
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
			</div>
		{/if}
	</div>
</SignInGate>

<style>
	.spines { padding: 0.75rem 0.375rem 0.5rem; }
	section[aria-label='Reading now'] { margin-bottom: 0.75rem; }
	.reading {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		gap: 0.625rem 1rem;
	}

	/* ── The row that chooses what is listed ── */
	.bar {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}
	.bar .tabs {
		min-width: 0;
		mask-image: linear-gradient(90deg, #000 calc(100% - 1.25rem), transparent);
	}
	.views {
		display: flex;
		align-items: center;
		gap: 0.125rem;
		margin-left: auto;
	}
	.stat-toggle {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2.375rem;
		padding-inline: 0.75rem;
		border-radius: 99px;
		font: 500 0.875rem var(--ui);
		color: var(--hint);
		transition: background-color 0.2s, color 0.2s;
	}
	.stat-toggle:hover { color: var(--ink); }
	.views [aria-expanded='true'] { background: var(--butter-tint); color: var(--butter); }
	.filters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
		padding-block: 0.5rem;
	}
	.filters .input {
		flex: 1 1 14rem;
		border-radius: 99px;
		padding-inline: 1.125rem;
	}
	.chips {
		display: flex;
		gap: 0.25rem;
	}
	.chips button {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2.375rem;
		padding-inline: 0.875rem;
		border-radius: 99px;
		font: 500 0.875rem var(--ui);
		color: var(--hint);
		transition: background-color 0.2s, color 0.2s;
	}
	.chips button:hover { color: var(--ink); }
	.chips [aria-pressed='true'] { background: var(--butter-tint); color: var(--butter); }
	.results {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-block: 0.375rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.results span { overflow-wrap: anywhere; }
	.results button { flex: none; display: inline-flex; align-items: center; gap: 0.25rem; color: var(--ink); }

	/* ── Statistics ── */
	.panel {
		margin-top: 0.625rem;
		padding: 1rem 1.125rem;
		border-radius: 1.25rem;
		background: var(--surf);
	}
	.figures {
		display: grid;
	}
	.figures > .btn {
		margin-top: 0.5rem;
	}
	dl {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.875rem 1rem;
		height: 100%;
		align-content: space-between;
	}
	dl div {
		display: flex;
		flex-direction: column-reverse;
		justify-content: start;
	}
	dt {
		font-size: 0.8125rem;
		color: var(--hint);
	}
	dd {
		font: 340 2.25rem/1.1 var(--title);
		letter-spacing: -0.035em;
		font-variant-numeric: lining-nums;
	}

	/* ── Entries ── */
	.month {
		margin-inline: -0.75rem;
		padding: 1rem 0.75rem 0;
		/* Months off the screen are not laid out until they are near it. */
		content-visibility: auto;
		contain-intrinsic-size: auto 14rem;
	}
	.month h2 {
		padding-bottom: 0.25rem;
		font-size: 1.375rem;
		font-weight: 400;
	}
	.section-title span {
		font: 400 0.875rem var(--ui);
		letter-spacing: 0;
		color: var(--hint);
	}
	.covers {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(5rem, 1fr));
		gap: 0.875rem 0.75rem;
		padding-top: 0.25rem;
	}
	.covers button {
		display: block;
		width: 100%;
		margin-bottom: 0.5rem;
		transition: transform 0.35s var(--ease);
	}
	.covers button:hover { transform: translateY(-4px); }
	.rows li {
		position: relative;
		display: grid;
		grid-template-columns: 2.25rem 2.75rem minmax(0, 1fr);
		gap: 0.75rem;
		align-items: center;
		padding-block: 0.5rem;
		border: 0;
	}
	/* The rule starts under the title, so the dates read as one column. */
	.rows li + li::before {
		content: '';
		position: absolute;
		inset: 0 0 auto 6.5rem;
		border-top: 1px solid;
		border-image: linear-gradient(90deg, var(--rule), transparent 90%) 1;
	}
	.rows li::after {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 -0.75rem;
		border-radius: 1rem;
		background: var(--card);
		opacity: 0;
		transition: opacity 0.2s;
	}
	.day {
		font: 360 1.75rem/1 var(--title);
		letter-spacing: -0.04em;
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--hint);
		transition: color 0.2s;
	}
	.rows li:hover .day { color: var(--butter); }
	.review :global(svg) { display: inline; margin-right: 0.375rem; vertical-align: -0.15em; }
	h3 { font-size: 1.1875rem; }
	h3 button {
		text-align: left;
		letter-spacing: inherit;
		overflow-wrap: anywhere;
	}
	h3 button::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.cover {
		position: relative;
		z-index: 1;
	}
	.book { display: grid; gap: 0.1875rem; }
	.book p {
		font-size: 0.875rem;
		color: var(--hint);
	}
	.review { display: none; }
	@media (max-width: 599px) {
		.library-page .head { padding: 0; }
		section[aria-label='Reading now'] { padding-top: 0.625rem; }
		.book p { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
		.views { gap: 0; margin-right: -0.625rem; }
		.stat-toggle { min-height: 2.75rem; }
		.chips { width: 100%; justify-content: space-between; gap: 0; }
		.chips button { padding-inline: clamp(0.5rem, 3.2vw, 0.875rem); }
	}
	@media (max-width: 349px) {
		.chips button :global(svg) { display: none; }
	}
	@media (min-width: 600px) {
		.panel { padding: 1.25rem 1.375rem; }
		.figures { grid-template-columns: 1fr 1.4fr; column-gap: 1rem; }
		.wide { grid-column: 1 / -1; }
		.book { grid-template-columns: minmax(0, 1fr) 9rem; column-gap: 1.5rem; align-items: center; }
		.book p { grid-column: 1; }
		.book :global(.marks) { grid-column: 2; grid-row: 1 / 3; }
	}
	/* A few books do not need a whole board to themselves. */
	@media (min-width: 760px) {
		.standing {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(21rem, 1fr));
			gap: 0.5rem 3.5rem;
		}
	}
	@media (min-width: 900px) {
		.covers {
			grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
			gap: 1.75rem 1.25rem;
		}
		.rows li {
			grid-template-columns: 2.75rem 3rem minmax(0, 3fr) minmax(0, 2fr);
			gap: 1.25rem;
		}
		.rows li + li::before { left: 8.25rem; }
		.rows li:hover::after { opacity: 1; }
		.review {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			overflow: hidden;
			font: 400 0.9375rem/1.45 var(--text);
			color: var(--muted);
		}
	}
</style>
