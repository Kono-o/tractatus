<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { resizeCover } from '$lib/api/books';
	import { myYear } from '$lib/api/queries';
	import type { Year, YearBook } from '$lib/api/schema';
	import { count, longDate, shortDate } from '$lib/format';
	import { bookHref, essayHref, profileHref, tagHref } from '$lib/links';
	import { turned } from '$lib/motion';
	import { resource } from '$lib/resource.svelte';
	import { girth } from '$lib/spine';
	import { countPages, pagesOf } from '$lib/stores/pages.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import { tint } from '$lib/stores/tint.svelte';
	import { inksOf, spread } from '$lib/sum';
	import { height, isEmpty, isOver, lasting, minutes, monthName, partOfDay, peak, thinkerOf, usualHour, WEEKDAYS } from '$lib/year';
	import Avatar from '$lib/components/Avatar.svelte';
	import BookLine from '$lib/components/BookLine.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Digits from '$lib/components/Digits.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Ratings from '$lib/components/Ratings.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';
	import Bookcase from '$lib/components/year/Bookcase.svelte';
	import DayShelf from '$lib/components/year/DayShelf.svelte';
	import Ribbons from '$lib/components/year/Ribbons.svelte';
	import Shelf from '$lib/components/Shelf.svelte';
	import Spine from '$lib/components/Spine.svelte';
	import Emblem from '$lib/components/year/Emblem.svelte';
	import Play from '$lib/components/year/Play.svelte';
	import TimeCounting from '$lib/components/year/TimeCounting.svelte';

	const now = new Date().getFullYear();
	const asked = $derived(page.url.searchParams.get('year'));
	/** Null is all of them. */
	const year = $derived(asked === 'all' ? null : Number(asked) || now);
	const read = resource(() => auth.userId && `${auth.userId} ${year}`, () => myYear(year), 'year ');
	const y = $derived(read.data);
	const years = $derived([...new Set([now, ...(y?.years ?? [])])].sort((a, b) => b - a));
	const show = (to: number | null) => goto(to === now ? '/stats' : `/stats?year=${to ?? 'all'}`, { replaceState: true, noScroll: true, keepFocus: true });

	const n = (value: number) => value.toLocaleString('en-GB');
	const rated = $derived(y?.books.ratings.reduce((a, b) => a + b, 0) ?? 0);
	const thinker = $derived(y && thinkerOf(y));
	const hour = $derived(y && usualHour(y) !== null ? peak(y.days.hours) : null);
	/** A book that holds two of them is there once. */
	function records({ books }: Year): { what: string; book: YearBook }[] {
		const { first, longest, shortest, quickest } = books;
		const all = [
			first && { what: `The first, ${shortDate(first.endDate)}`, book: first },
			longest?.pageCount && { what: `The longest, ${count(longest.pageCount, 'page')}`, book: longest },
			shortest?.pageCount && shortest.bookId !== longest?.bookId && { what: `The shortest, ${count(shortest.pageCount, 'page')}`, book: shortest },
			quickest && { what: `The quickest, ${count(quickest.days, 'day')}`, book: quickest }
		].flatMap((it) => (it ? [it] : []));
		return [...Map.groupBy(all, ({ book }) => book.bookId).values()].map((same) => ({ book: same[0].book, what: same.map(({ what }, i) => (i ? what[0].toLowerCase() + what.slice(1) : what)).join(', and ') }));
	}
	/** What is known of the books of each month. */
	$effect(() => void countPages(y?.books.all ?? []));
	const piled = $derived(Array.from({ length: 12 }, (_, m) => y?.books.all.filter(({ endDate }) => Number(endDate.slice(5, 7)) === m + 1) ?? []));
	let month = $state<number | null>(null);
	const mostIn = (all: number[]) => Math.max(1, ...all);
</script>

<Meta title="Stats" description="What you read and wrote, in numbers." noindex />

{#snippet figure(value: number, one: string, many = `${one}s`)}<div><dt>{value === 1 ? one : many}</dt><dd><Digits of={n(value)} /></dd></div>{/snippet}

<SignInGate title="Your stats" reason="Sign in to see what you read and wrote, in numbers.">
	<div class="shell library-page">
		<header class="pagehead"><h1>Stats</h1></header>
		<div class="tabs" role="group" aria-label="Year">
			{#each years as one (one)}<button type="button" aria-current={year === one ? 'true' : undefined} onclick={() => show(one)}>{one}</button>{/each}
			<button type="button" aria-current={year === null ? 'true' : undefined} onclick={() => show(null)}>All time</button>
		</div>

		{#if read.error && !y}<LoadError message={read.error} retry={read.reload} />
		{:else if !y || y.year !== year}<div class="wait"><Skeleton rows={5} /></div>
		{:else if isEmpty(y)}
			<Empty title={year ? `Nothing in ${year} yet` : 'Nothing yet'} body="Finish a book or publish an essay, and it is counted here."><a class="btn btn--primary" href="/books">Find a book</a></Empty>
		{:else}
			<div class="panels" {@attach turned(() => (year === null ? years.length : years.indexOf(year)))}>
				{#if year}<div class="wide"><Play {year} reader={y.reader} note={isOver(year) ? undefined : 'So far, as slides you can share'} /></div>{/if}

				<section class="wide" aria-label="In short">
					<dl class="large">
						{#if y.books.finished}{@render figure(y.books.finished, 'book')}{/if}
						{#if y.books.pages}{@render figure(y.books.pages, 'page')}{/if}
						{#if y.essays.published}{@render figure(y.essays.published, 'essay written', 'essays written')}{/if}
						{#if y.essays.words}{@render figure(y.essays.words, 'word written', 'words written')}{/if}
						{#if y.reading.essays}{@render figure(y.reading.essays, 'essay read', 'essays read')}{/if}
						{#if y.days.active}{@render figure(y.days.active, 'day here', 'days here')}{/if}
					</dl>
				</section>

				{#if minutes(y)}
					<section class="time">
						<h2>Time</h2>
						<p class="big"><Digits of={n(lasting(minutes(y)).n)} /> <span>{lasting(minutes(y)).unit}</span></p>
						<div class="ribbons">{#key y}<Ribbons {y} inks={['--sky', '--lilac', '--indigo']} />{/key}</div>
						<p class="note">{#if y.time.books}Books are estimated from their pages.{/if}{' '}{#if !social.countsTime}Essays and writing are not counted, as you chose below.{:else if y.time.since}Essays and writing are counted since {longDate(y.time.since)}.{/if}</p>
					</section>
				{/if}

				{#if y.days.active}
					<section data-hue="lilac">
						<h2>Time of day</h2>
						<div class="hours"><DayShelf hours={y.days.hours} books={y.books.all} ask /></div>
						<div class="week" role="img" aria-label="Most on {WEEKDAYS[y.days.weekdays.indexOf(mostIn(y.days.weekdays))]}">
							{#each y.days.weekdays as things, d (d)}<span><i style:--part={things / mostIn(y.days.weekdays)}></i>{WEEKDAYS[d].slice(0, 2)}</span>{/each}
						</div>
						<p class="note">{hour === null ? 'The hours at which you log, write and comment.' : `Mostly ${partOfDay(hour)}, and most of all on a ${WEEKDAYS[y.days.weekdays.indexOf(mostIn(y.days.weekdays))]}.`}</p>
					</section>
				{/if}

				{#if y.books.all.length > 1}
					<section class="wide" aria-label="Books read"><Shelf books={y.books.all.toReversed()} faced={(book) => y.books.best.slice(0, 1 + Math.floor(y.books.all.length / 9)).some(({ bookId }) => bookId === book.bookId)} href={(book) => bookHref(book.bookId)} high={148} gap={24} /></section>
				{/if}

				{#if y.days.calendar && year && y.days.active}
					<section class="wide calendar" data-hue="lilac">
						<h2>Days {#if y.days.streak && y.days.streak.days > 1}<small>{y.days.streak.days} in a row, from {shortDate(y.days.streak.from)}</small>{/if}</h2>
						<Bookcase {year} calendar={y.days.calendar} inks={spread(inksOf('own', y.reader.avatarSeed || y.reader.userId, tint.dye ?? dyeOf(y.reader.avatarUrl)), 12)} ask />
					</section>
				{/if}

				{#if y.books.finished}
					<section>
						<h2>Books by month</h2>
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div class="piles" style:--tall={mostIn(y.books.months)} data-hue="sky" onpointerleave={() => (month = null)}>
							{#each y.books.months as books, m (m)}
								<div class={{ dim: month !== null && month !== m }} onpointerenter={() => (month = m)} onpointerdown={() => (month = m)}>
									<span>{#each { length: Math.min(books, 40) }, i (i)}{const book = $derived(piled[m][i])}<i style:--i={i + m} style:width="{84 + ((i * 7 + m) % 5) * 4}%" style:flex-grow={girth(book ? pagesOf(book) : null)}><Spine title={book?.title ?? `${m} ${i}`} src={book?.coverUrl} lying plain /></i>{/each}</span>{monthName(m)[0]}
								</div>
							{/each}
						</div>
						<p class="note" aria-live="polite">{month === null ? `Most in ${monthName(y.books.months.indexOf(mostIn(y.books.months)))}, with ${count(mostIn(y.books.months), 'book')}.` : `${count(y.books.months[month], 'book')} in ${monthName(month)}.`}{#if month === null && y.books.before}{' '}{y.books.before} the year before.{/if}</p>
						<dl>
							{@render figure(y.books.authors, 'author')}
							{#if y.books.rereads}{@render figure(y.books.rereads, 'reread')}{/if}
							{#if y.books.reviews}{@render figure(y.books.reviews, 'review')}{/if}
							{#if y.books.liked}{@render figure(y.books.liked, 'loved', 'loved')}{/if}
						</dl>
						{#if y.books.pages}<p class="note">On top of each other they are {height(y.books.pages).cm} high.</p>{/if}
					</section>
				{/if}

				{#if rated}
					<section>
						<h2>Ratings</h2>
						<Ratings stats={{ average: y.books.averageRating, ratings: rated, distribution: y.books.ratings }} />
						{#if y.books.best.length}
							<ul class="covers" aria-label="The best">{#each y.books.best.slice(0, 5) as book, i (`${book.bookId} ${i}`)}<li><a href={bookHref(book.bookId)} aria-label={book.title}><Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} author={book.bookAuthor} /></a></li>{/each}</ul>
						{/if}
					</section>
				{/if}

				{#if y.books.topAuthors.length}
					<section>
						<h2>Authors</h2>
						<ol class="authors">
							{#each y.books.topAuthors as { author, books, covers } (author)}
								<li><span class="stack" style:--many={Math.min(3, covers.length)}>{#each covers.slice(0, 3) as book, i (`${book.bookId} ${i}`)}<span style:--i={i}><Cover src={resizeCover(book.coverUrl, 'S')} title={book.title} /></span>{/each}</span><b>{author}</b><small>{count(books, 'book')}</small></li>
							{/each}
						</ol>
					</section>
				{/if}

				{#if records(y).length > 1}
					<section>
						<h2>Records</h2>
						<ul class="records">{#each records(y) as { what, book } (what)}<li><a href={bookHref(book.bookId)}><BookLine title={book.title} note={what} cover={book.coverUrl} /></a></li>{/each}</ul>
					</section>
				{/if}

				{#if y.essays.published}
					<section>
						<h2>Writing</h2>
						<dl>
							{@render figure(y.essays.published, 'essay')}
							{@render figure(y.essays.words, 'word')}
							{#if y.essays.likes}{@render figure(y.essays.likes, 'like')}{/if}
							{#if y.essays.comments}{@render figure(y.essays.comments, 'comment')}{/if}
							{#if y.essays.readers}{@render figure(y.essays.readers, 'reader')}{/if}
							{#if y.essays.readFor}{@render figure(lasting(y.essays.readFor).n, `${lasting(y.essays.readFor).unit} read by others`, `${lasting(y.essays.readFor).unit} read by others`)}{/if}
						</dl>
						{#if y.essays.loved}<p class="note">Liked most: <a class="link" href={essayHref(y.reader.username, y.essays.loved.slug)}>{y.essays.loved.title}</a></p>{/if}
						{#if y.essays.longest && y.essays.longest.id !== y.essays.loved?.id}<p class="note">The longest: <a class="link" href={essayHref(y.reader.username, y.essays.longest.slug)}>{y.essays.longest.title}</a>, {count(y.essays.longest.wordCount, 'word')}</p>{/if}
					</section>
				{/if}

				{#if y.reading.essays}
					<section>
						<h2>Reading essays</h2>
						<dl>
							{@render figure(y.reading.essays, 'essay')}
							{@render figure(y.reading.writers, 'writer')}
							{@render figure(y.reading.words, 'word')}
						</dl>
						{#if y.reading.writer}<a class="person" href={profileHref(y.reading.writer.username)}><Avatar of={y.reading.writer} size={40} /><span><b>@{y.reading.writer.username}</b><small>Read most, {count(y.reading.writer.essays, 'essay')}</small></span></a>{/if}
						{#if y.reading.tags.length}<p class="tags">{#each y.reading.tags as tag (tag)}<a href={tagHref(tag)}>{tag}</a>{/each}</p>{/if}
					</section>
				{/if}

				{#if y.people.heard || y.people.comments || y.people.likesGiven || y.people.followers || y.people.messages}
					<section>
						<h2>People</h2>
						<dl>
							{#if y.people.heard}{@render figure(y.people.heard, 'reaction to you', 'reactions to you')}{/if}
							{#if y.people.followers}{@render figure(y.people.followers, 'new follower')}{/if}
							{#if y.people.likesGiven}{@render figure(y.people.likesGiven, 'like given', 'likes given')}{/if}
							{#if y.people.comments}{@render figure(y.people.comments, 'comment written', 'comments written')}{/if}
							{#if y.people.messages}{@render figure(y.people.messages, 'message sent', 'messages sent')}{/if}
						</dl>
						{#if y.people.closest}<a class="person" href={profileHref(y.people.closest.username)}><Avatar of={y.people.closest} size={40} /><span><b>@{y.people.closest.username}</b><small>You talked the most. Only you see this.</small></span></a>{/if}
					</section>
				{/if}

				{#if thinker}
					<section class="thinker">
						<span class="drawing"><Emblem of={thinker.id} /></span>
						<div><small>{thinker.kind}</small><h2>{thinker.name}</h2><p>{thinker.because}</p><p class="note">{thinker.fact}</p></div>
					</section>
				{/if}
			</div>
		{/if}
		{#if y}<section class="counting" id="counting" aria-label="Counting time"><TimeCounting onerase={read.reload} /></section>{/if}
	</div>
</SignInGate>

<style>
	.wait {
		padding-top: 1rem;
	}
	.panels {
		display: grid;
		gap: 0.625rem;
		margin-top: 0.625rem;
	}
	.counting {
		display: grid;
		gap: 1.125rem;
		margin-top: 0.625rem;
	}
	section {
		min-width: 0;
		padding: 1.125rem 1.25rem 1.25rem;
		border-radius: 1.25rem;
		background: var(--surf);
	}
	h2 {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1rem;
		font: 430 1.25rem/1.2 var(--title);
		letter-spacing: -0.016em;
	}
	h2 small,
	.note {
		font: 0.875rem/1.45 var(--ui);
		letter-spacing: 0;
		color: var(--hint);
	}
	.note {
		margin-top: 0.875rem;
		text-wrap: pretty;
	}
	.note + .note {
		margin-top: 0.25rem;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.25rem, 1fr));
		gap: 1rem;
	}
	dl > div {
		display: flex;
		flex-direction: column-reverse;
		justify-content: start;
	}
	dt {
		font-size: 0.8125rem;
		line-height: 1.35;
		color: var(--hint);
	}
	dd {
		font: 360 2rem/1.1 var(--title);
		letter-spacing: -0.035em;
		font-variant-numeric: lining-nums;
	}
	.large {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.25rem 1rem;
	}
	.large dd {
		font-size: clamp(2.375rem, 1.6rem + 3vw, 3.25rem);
		line-height: 1;
	}
	.big {
		font: 360 clamp(2.75rem, 2rem + 3vw, 3.75rem) / 0.95 var(--title);
		letter-spacing: -0.045em;
		font-variant-numeric: lining-nums;
	}
	.big span {
		font-size: 0.46em;
		letter-spacing: -0.02em;
	}

	.time {
		display: flex;
		flex-direction: column;
	}
	.time h2 {
		margin-bottom: 0.5rem;
	}
	.ribbons {
		position: relative;
		flex: 1;
		min-height: 15rem;
		margin-top: 1rem;
	}
	.hours {
		container-type: size;
		height: 17rem;
	}

	.week {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		max-width: 24rem;
		margin: 1.25rem auto 0;
	}
	.week span {
		display: grid;
		grid-template-rows: 4.5rem auto;
		align-items: end;
		justify-items: center;
		gap: 0.5rem;
		font: 500 0.75rem/1 var(--ui);
		color: var(--hint);
		background: linear-gradient(var(--raised) 0 0) 0 4.5rem / 100% 5px no-repeat;
		row-gap: 0.75rem;
	}
	.week i {
		width: 62%;
		height: calc(8% + var(--part) * 92%);
		border-radius: 2px 2px 0 0;
		background: linear-gradient(90deg, rgb(0 0 0 / 0.16), rgb(255 255 255 / 0.12) 24%, transparent 50%, rgb(0 0 0 / 0.14)), var(--hue);
	}
	.calendar {
		--gap: 0.875rem 2rem;
		--high: 29rem;
	}
	@media (min-width: 720px) {
		.calendar {
			--across: 2;
			--high: 20rem;
		}
	}

	.piles {
		--thick: min(0.5625rem, calc(5.5rem / var(--tall) - 1px));
		display: grid;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		gap: 0.25rem;
		font: 500 0.75rem/1 var(--ui);
		color: var(--hint);
		text-align: center;
	}
	.piles > div {
		transition: opacity 0.2s;
	}
	.piles .dim {
		opacity: 0.4;
	}
	.piles span {
		display: flex;
		flex-direction: column-reverse;
		gap: 1px;
		height: calc(var(--tall) * (var(--thick) + 1px));
		min-height: 2.5rem;
		border-bottom: 2px solid var(--raised);
		margin-bottom: 0.4375rem;
	}
	.piles i {
		/* As much of the pile as it has of the pages. */
		flex: 1 1 0;
		max-height: calc(var(--thick) * 1.6);
		margin-inline: auto;
		animation: settle 0.5s calc(var(--i) * 25ms) var(--ease) backwards;
	}
	.piles ~ dl {
		margin-top: 1.125rem;
		grid-template-columns: repeat(4, minmax(0, auto));
	}
	.covers {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 0.625rem;
		margin-top: 1.5rem;
	}
	.authors {
		display: grid;
		gap: 0.75rem;
	}
	.authors li {
		display: grid;
		grid-template-columns: 4.5rem minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.75rem;
	}
	.stack {
		display: grid;
		grid-template-columns: repeat(3, 1.125rem);
	}
	.stack > span {
		grid-row: 1;
		grid-column: calc(var(--i) + 1);
		width: 2rem;
		z-index: calc(3 - var(--i));
	}
	.authors b,
	.person b {
		font: 430 1.0625rem/1.25 var(--title);
		letter-spacing: -0.012em;
	}
	.authors small,
	.person small {
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.records {
		display: grid;
		gap: 0.75rem;
	}
	.records :global(small) {
		white-space: normal;
		line-height: 1.35;
	}
	.person {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-top: 1.25rem;
	}
	.person span:not(:global(.avatar)) {
		display: grid;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		margin-top: 1.125rem;
	}
	.tags a {
		padding: 0.375rem 0.75rem;
		border-radius: 99px;
		background: var(--btn);
		font: 500 0.8125rem/1.3 var(--ui);
	}
	.thinker {
		display: flex;
		align-items: center;
		gap: 1.25rem;
	}
	.drawing {
		flex: none;
		width: 6rem;
	}
	.thinker small {
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.thinker h2 {
		margin-bottom: 0.375rem;
		font-size: 1.75rem;
		line-height: 1;
	}
	.thinker p {
		font-size: 0.9375rem;
		margin-top: 0;
	}
	@media (min-width: 640px) {
		.large {
			grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr));
		}
	}
	@media (min-width: 860px) {
		.panels {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			grid-auto-flow: dense;
			gap: 0.875rem;
			margin-top: 0.875rem;
		}
		.wide {
			grid-column: 1 / -1;
		}
		section {
			padding: 1.375rem 1.5rem 1.5rem;
		}
		.calendar {
			--across: 3;
			--high: 15rem;
			--gap: 1.5rem 1.75rem;
		}
	}
	@keyframes settle {
		from {
			opacity: 0;
			transform: translateY(-14px);
		}
	}
</style>
