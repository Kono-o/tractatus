<script module lang="ts">
	let greeted = false;
</script>

<script lang="ts">
	import Minus from '@lucide/svelte/icons/minus';
	import Play from '@lucide/svelte/icons/play';
	import { auth } from '$lib/api/auth.svelte';
	import { myYear, yearsAround } from '$lib/api/queries';
	import { sharedYearHref, yearHref } from '$lib/links';
	import { unfold } from '$lib/motion';
	import { resource } from '$lib/resource.svelte';
	import { quiet } from '$lib/marble';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import { tint } from '$lib/stores/tint.svelte';
	import { yearly } from '$lib/stores/yearly.svelte';
	import { inksOf, shelfOf } from '$lib/sum';
	import { figuresOf, isEmpty } from '$lib/year';
	import Avatar from '../Avatar.svelte';
	import Marble from '../Marble.svelte';
	import Shelf from '../Shelf.svelte';
	import Confetti from './Confetti.svelte';

	/**
	 * The year that is over, at the head of the feed for its week: a card until it has been watched or
	 * made smaller, and a pill from then on. Beside it are the years of whoever they follow and has put
	 * theirs out.
	 */
	const year = $derived(yearly.year);
	/** It is only greeted once, and not each time they come back to the feed. */
	const first = !greeted;
	$effect(() => void (y && (greeted = true)));
	const due = $derived(year !== null && Boolean(auth.userId));
	const mine = resource(() => (due ? `${auth.userId} ${year}` : null), () => myYear(year), 'year ');
	const others = resource(() => (due ? `${auth.userId} ${year} around` : null), () => yearsAround(year!), 'years ');
	const y = $derived(mine.data && !isEmpty(mine.data) ? mine.data : null);
	$effect(() => void (y && yearly.found()));
	const seed = $derived(y ? y.reader.avatarSeed || y.reader.userId : '');
	const dye = $derived(tint.dye ?? (y ? dyeOf(y.reader.avatarUrl) : null) ?? quiet(seed));
	const shelf = $derived(y ? shelfOf(y, 1, 3).map(({ book, faced }) => ({ ...book, faced })) : []);
	const said = $derived(y ? figuresOf(y).slice(0, 2).map(([value, label]) => `${value} ${label}`).join(', ') : '');
</script>

{#if due && year !== null && (y || others.data?.length)}
	<section class="invite" aria-label="The year {year}" transition:unfold>
		{#if y && !yearly.small}
			<div class="card" transition:unfold>
				<a href={yearHref(year)}>
					<span class="paper"><Marble {seed} {dye} /></span>
					<span class="words"><small>@{y.reader.username}</small><strong>Your {year}<span class="more">&nbsp;is here</span></strong><span>{said}</span></span>
					{#if shelf.length}<span class="shelf" aria-hidden="true"><Shelf books={shelf} faced={({ faced }) => faced} rows={1} gap={0} most={200} centred board={false} lasts={600} delay={350} /></span>{/if}
					<em><Play size={15} fill="currentColor" />Watch</em>
					{#if first}<Confetti inks={inksOf('own', seed, dye)} delay={700} many={46} from={1.05} />{/if}
				</a>
				<button type="button" aria-label="Make it smaller" title="Make it smaller" onclick={yearly.shrink}><Minus size={17} /></button>
			</div>
		{/if}
		{#if (y && yearly.small) || others.data?.length}
			<ul aria-label="Years to watch">
				{#if y && yearly.small}<li class="own"><a href={yearHref(year)}><span class="paper"><Marble {seed} {dye} /></span><Play size={13} fill="currentColor" />Your {year}</a></li>{/if}
				{#each others.data ?? [] as reader (reader.userId)}<li><a href={sharedYearHref(reader.username, year)}><Avatar of={reader} size={28} />@{reader.username}<span class="sr-only">’s {year}</span></a></li>{/each}
			</ul>
		{/if}
	</section>
{/if}

<style>
	.invite {
		margin-block: 0.625rem;
	}
	.card {
		position: relative;
	}
	.card a {
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template: minmax(0, 1fr) auto / minmax(0, 1fr) auto;
		column-gap: 0.5rem;
		height: 8.25rem;
		padding: 0.75rem 1rem 0.75rem 1.125rem;
		border-radius: 1.25rem;
		overflow: hidden;
		background: #000;
		color: #fff;
	}
	.paper {
		position: absolute;
		inset: 0;
		z-index: -1;
		filter: brightness(0.7) saturate(1.12);
		transition: scale 1.2s var(--ease);
	}
	.words {
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
		min-width: 0;
		font: 500 0.8125rem/1.3 var(--ui);
	}
	.words small {
		flex: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 600 1.0625rem/1.25 var(--ui);
	}
	strong {
		font: 430 1.75rem/1.05 var(--title);
		font-variant-numeric: lining-nums;
		letter-spacing: -0.03em;
	}
	/* They stand on the lower edge of it. */
	.shelf {
		grid-area: 1 / 2 / 3 / 2;
		align-self: end;
		width: clamp(7rem, 34vw, 15rem);
		height: 5.5rem;
		margin-bottom: -0.75rem;
	}
	em {
		grid-area: 2 / 1;
		justify-self: start;
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2.125rem;
		padding-inline: 0.8125rem 0.9375rem;
		border-radius: 99px;
		background: #fff;
		color: #000;
		font: 560 0.875rem/1 var(--ui);
		transition: scale 0.35s var(--spring);
	}
	.card a:active em {
		scale: 0.95;
	}
	button {
		position: absolute;
		top: 0;
		right: 0;
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		color: #fff;
	}
	ul {
		display: flex;
		gap: 0.375rem;
		margin-inline: calc(-1 * var(--pad));
		padding-inline: var(--pad);
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
	}
	.card + ul {
		margin-top: 0.5rem;
	}
	li {
		flex: none;
	}
	li a {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: center;
		gap: 0.4375rem;
		height: 2.25rem;
		padding-inline: 0.25rem 0.875rem;
		border-radius: 99px;
		overflow: hidden;
		background: var(--btn);
		font: 540 0.875rem/1 var(--ui);
		transition: scale 0.35s var(--spring);
	}
	li a:active {
		scale: 0.96;
	}
	.own a {
		padding-inline: 0.8125rem 0.9375rem;
		background: #000;
		color: #fff;
	}
	@media (max-width: 479px) {
		.more {
			display: none;
		}
	}
	@media (min-width: 860px) {
		.card a {
			padding-right: 3.5rem;
		}
		.shelf {
			height: 6.5rem;
		}
	}
	@media (hover: hover) {
		.card:hover .paper,
		.own:hover .paper {
			scale: 1.06;
		}
		.card a:hover em {
			scale: 1.04;
		}
	}
</style>
