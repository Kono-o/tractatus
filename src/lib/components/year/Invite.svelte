<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import X from '@lucide/svelte/icons/x';
	import { auth } from '$lib/api/auth.svelte';
	import { resizeCover } from '$lib/api/books';
	import { myYear, yearsAround } from '$lib/api/queries';
	import { sharedYearHref, yearHref } from '$lib/links';
	import { unfold } from '$lib/motion';
	import { resource } from '$lib/resource.svelte';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import { yearly } from '$lib/stores/yearly.svelte';
	import { standing } from '$lib/sum';
	import { figuresOf, isEmpty } from '$lib/year';
	import Avatar from '../Avatar.svelte';
	import Cover from '../Cover.svelte';
	import Marble from '../Marble.svelte';
	import Slim from './Play.svelte';

	/**
	 * The year as it ends, at the head of the feed: large until it has been watched, then a line, until it
	 * is sent away. Under it are the years of whoever they follow and has put theirs out.
	 */
	const year = yearly.year;
	const due = $derived(year !== null && !yearly.away && Boolean(auth.userId));
	const mine = resource(() => (due ? `${auth.userId} ${year}` : null), () => myYear(year), 'year ');
	const others = resource(() => (due ? `${auth.userId} ${year} around` : null), () => yearsAround(year!), 'years ');
	const y = $derived(mine.data && !isEmpty(mine.data) ? mine.data : null);
	$effect(() => void (y && yearly.found()));
	const books = $derived(y ? standing(y) : []);
	const said = $derived(y ? figuresOf(y).slice(0, 3).map(([value, label]) => `${value} ${label}`).join(', ') : '');
</script>

{#if due && year !== null && (y || others.data?.length)}
	<section class="invite" aria-label="The year {year}" transition:unfold>
		{#if y && yearly.seen}<Slim {year} reader={y.reader} note={said} />
		{:else if y}
			<a class="launch" href={yearHref(year)}>
				<span class="paper"><Marble seed={y.reader.avatarSeed || y.reader.userId} dye={dyeOf(y.reader.avatarUrl)} /></span>
				<span class="front" aria-hidden="true">
					<span class="figures">{#each String(year) as digit, i (i)}<i style:--i={i}><b>{digit}</b></i>{/each}</span>
					{#if books.length}<span class="books">{#each books as { bookId, title, bookAuthor, coverUrl }, i (bookId)}<span style:--i={i}><Cover src={resizeCover(coverUrl, 'M')} {title} author={bookAuthor} eager /></span>{/each}</span>{/if}
				</span>
				<span class="foot">
					<span><strong>Your {year} is here</strong><small>{said}</small></span>
					<em><Play size={16} fill="currentColor" />Watch</em>
				</span>
			</a>
		{/if}
		{#if y}<button type="button" class={['away', { slim: yearly.seen }]} aria-label="Hide this" onclick={yearly.dismiss}><X size={16} /></button>{/if}
		{#if others.data?.length}
			<ul aria-label="Years of readers you follow">
				{#each others.data as reader (reader.userId)}<li><a href={sharedYearHref(reader.username, year)}><span class="ring"><Avatar of={reader} size={54} /></span><small>@{reader.username}</small></a></li>{/each}
			</ul>
		{/if}
	</section>
{/if}

<style>
	.invite {
		position: relative;
		margin-block: 0.75rem 0.75rem;
	}
	.launch {
		position: relative;
		isolation: isolate;
		container-type: inline-size;
		display: block;
		border-radius: 1.5rem;
		overflow: hidden;
		background: #000;
		color: #fff;
	}
	.paper {
		position: absolute;
		inset: 0;
		z-index: -1;
		filter: brightness(0.72) saturate(1.1);
		transition: scale 1.2s var(--ease);
	}
	.front {
		display: block;
		padding: 2.375rem 1.25rem 0;
	}
	.figures {
		display: flex;
		justify-content: center;
		font: 400 min(39cqw, 15rem) / 0.72 var(--title);
		font-variant-numeric: lining-nums;
		letter-spacing: -0.045em;
	}
	.figures i {
		height: 0.86em;
		margin-block: -0.07em;
		overflow: clip;
		font-style: normal;
	}
	.figures b {
		position: relative;
		top: 0.17em;
		display: block;
		font-weight: inherit;
		animation: up 1s calc(0.15s + var(--i) * 0.08s) var(--ease) backwards;
	}
	.books {
		position: relative;
		display: flex;
		justify-content: center;
		gap: 2.2cqw;
		margin-top: max(-10cqw, -3.75rem);
	}
	.books > span {
		width: min(14.5cqw, 5.25rem);
		animation: stand 0.85s calc(0.55s + var(--i) * 80ms) var(--ease) backwards;
		transition: translate 0.45s calc(var(--i) * 25ms) var(--spring);
	}
	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 1.375rem 1.25rem 1.25rem;
	}
	.foot > span {
		display: grid;
		gap: 0.25rem;
		min-width: 0;
	}
	strong {
		font: 430 1.5rem/1.05 var(--title);
		text-wrap: balance;
		letter-spacing: -0.025em;
	}
	.foot small {
		font: 500 0.8125rem/1.3 var(--ui);
	}
	em {
		display: inline-flex;
		align-items: center;
		flex: none;
		gap: 0.4375rem;
		min-height: 2.75rem;
		padding-inline: 1rem 1.125rem;
		border-radius: 99px;
		background: #fff;
		color: #000;
		font: 560 0.9375rem/1 var(--ui);
		transition: scale 0.35s var(--spring);
	}
	.launch:active em {
		scale: 0.95;
	}
	.away {
		position: absolute;
		top: 0;
		right: 0;
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		color: #fff;
	}
	.invite > :global(.play) {
		padding-right: 3.75rem;
	}
	ul {
		display: flex;
		gap: 0.75rem;
		margin: 0.625rem calc(-1 * var(--pad)) 0;
		padding: 0.25rem var(--pad) 0;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
	}
	li {
		flex: none;
		width: 4.25rem;
	}
	li a {
		display: grid;
		justify-items: center;
		gap: 0.375rem;
	}
	.ring {
		display: block;
		padding: 2.5px;
		border-radius: 50%;
		box-shadow: 0 0 0 2px var(--accent);
		transition: scale 0.35s var(--spring);
	}
	li a:active .ring {
		scale: 0.94;
	}
	li small {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 500 0.75rem/1.3 var(--ui);
		color: var(--muted);
	}
	@media (hover: hover) {
		.launch:hover .paper {
			scale: 1.05;
		}
		.launch:hover .books > span {
			translate: 0 -0.5rem;
		}
		.launch:hover em {
			scale: 1.04;
		}
	}
	@keyframes up {
		from {
			transform: translateY(105%);
		}
	}
	@keyframes stand {
		from {
			opacity: 0;
			transform: translateY(2.5rem) rotate(5deg);
		}
	}
</style>
