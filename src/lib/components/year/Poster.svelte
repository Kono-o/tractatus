<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import type { Year } from '$lib/api/schema';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import { figures, rankings, spanOf, standing, tintsOf, weeksOf, type PaperId } from '$lib/sum';
	import { thinkerOf } from '$lib/year';
	import Avatar from '../Avatar.svelte';
	import Cover from '../Cover.svelte';
	import Counter from './Counter.svelte';
	import Emblem from './Emblem.svelte';

	/** The whole year on one page. The sheet it stands on is behind the slide. The picture of it is drawn by the server, from the same parts. */
	let { y, paper }: { y: Year; paper: PaperId } = $props();
	const books = $derived(standing(y));
	const lists = $derived(rankings(y));
	const facts = $derived(figures(y));
	const of = $derived(thinkerOf(y));
	const year = $derived(weeksOf(y));
	const tints = $derived(tintsOf(paper, y.reader.avatarSeed || y.reader.userId, dyeOf(y.reader.avatarUrl), year?.weeks ?? 1));
	const STEP = 10;
</script>

<div class="poster">
	<div class="front">
		<div class="figures" aria-label={String(y.year)}>{#each String(y.year) as digit, i (i)}<span aria-hidden="true"><b style:--i={i}>{digit}</b></span>{/each}</div>
		{#if books.length}<div class="books">{#each books as { bookId, title, bookAuthor, coverUrl }, i (bookId)}<div style:--i={i}><Cover src={resizeCover(coverUrl, 'M')} {title} author={bookAuthor} eager /></div>{/each}</div>{/if}
	</div>

	{#if lists.length}
		<div class="lists">
			{#each lists as { name, rows }, k (name)}
				<div style:--k={k}>
					<h3>{name}</h3>
					<ul>{#each rows as { what, kind, more }, i (what)}<li><small>{kind ?? i + 1}</small><span>{what}</span>{#if more}<small>{more}</small>{/if}</li>{/each}</ul>
				</div>
			{/each}
		</div>
	{/if}

	<dl>
		{#each facts as { value, unit, label }, i (label)}
			<div style:--i={i}><dt>{label}</dt><dd>{#if /^[\d,]+$/.test(value)}<Counter to={Number(value.replaceAll(',', ''))} delay={900 + i * 70} />{:else}{value}{/if}{#if unit}<small>{unit}</small>{/if}</dd></div>
		{/each}
	</dl>

	{#if year}
		<div class="strip">
			<svg viewBox="0 0 {year.weeks * STEP - 1.8} {7 * STEP - 1.8}" aria-hidden="true">
				{#each year.days as { week, day, level }, i (i)}<rect x={week * STEP} y={day * STEP} width="8.2" height="8.2" rx="2.2" class={{ lit: level }} fill={level ? tints[week] : '#fff'} fill-opacity={level || 0.1} style:--w={week} />{/each}
			</svg>
			<p aria-hidden="true">{#each year.months as { name, week } (name)}<span style:left="{(week / year.weeks) * 100}%">{name}</span>{/each}</p>
		</div>
	{/if}

	<footer>
		{#if of}<span class="drawing"><Emblem of={of.id} delay={1900} /></span><p><b>{of.name}</b>{of.kind}</p>{/if}
		<p class="who"><span><Avatar of={y.reader} size={20} eager />@{y.reader.username}</span>{spanOf(y.year!)}</p>
	</footer>
</div>

<style>
	/* All of it is measured by the slide, so that it fits a short phone as it does a long one. */
	.poster {
		--u: min(1cqh, 1.82cqw);
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: calc(var(--u) * 1.4);
		width: 100%;
		max-width: calc(var(--u) * 62);
		height: 100%;
		max-height: calc(var(--u) * 108);
		margin: auto;
	}
	.figures {
		display: flex;
		justify-content: center;
		font: 400 calc(var(--u) * 25.5) / 0.72 var(--title);
		font-variant-numeric: lining-nums;
		letter-spacing: -0.045em;
	}
	.figures span {
		overflow: clip;
		height: 0.86em;
		margin-block: -0.07em;
	}
	.figures b {
		position: relative;
		top: 0.17em;
		display: block;
		font-weight: inherit;
		animation: up 0.9s calc(0.1s + var(--i) * 0.07s) var(--ease) backwards;
	}
	.books {
		position: relative;
		display: flex;
		justify-content: center;
		gap: calc(var(--u) * 1.5);
		margin-top: calc(var(--u) * -6.4);
	}
	.books > div {
		width: calc(var(--u) * 9.6);
		animation: stand 0.85s calc(0.55s + var(--i) * 80ms) var(--ease) backwards;
	}
	h3,
	small,
	dt,
	.strip p,
	footer p {
		font: 500 max(0.6875rem, calc(var(--u) * 2)) / 1.2 var(--ui);
		letter-spacing: 0;
		color: rgb(255 255 255 / 0.72);
	}
	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
		grid-auto-flow: column;
		gap: calc(var(--u) * 2.4);
	}
	.lists > div {
		min-width: 0;
		animation: fade-in 0.7s calc(0.95s + var(--k) * 0.15s) backwards;
	}
	h3 {
		margin-bottom: calc(var(--u) * 0.5);
	}
	li {
		display: flex;
		align-items: baseline;
		gap: 0.3125rem;
		font: 420 calc(var(--u) * 2.35) / 1.42 var(--title);
		letter-spacing: -0.02em;
	}
	li span {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	li small:first-child {
		min-width: 0.7em;
	}
	.lists > div:nth-child(2) li small:first-child {
		min-width: 4.1em;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: calc(var(--u) * 2.6) 0.5rem;
	}
	dl > div {
		display: flex;
		flex-direction: column-reverse;
		gap: calc(var(--u) * 0.5);
		animation: rise-in 0.6s calc(0.85s + var(--i) * 60ms) var(--ease) backwards;
	}
	dd {
		display: flex;
		align-items: baseline;
		gap: 0.1em;
		font: 400 calc(var(--u) * 5.4) / 0.86 var(--title);
		font-variant-numeric: lining-nums;
		letter-spacing: -0.04em;
	}
	dd small {
		font: 420 0.5em/0.8 var(--title);
		color: inherit;
	}
	dt {
		white-space: nowrap;
	}
	.strip svg {
		display: block;
		width: 100%;
		overflow: visible;
	}
	.lit {
		transform-box: fill-box;
		transform-origin: center;
		animation: light 0.5s calc(1.1s + var(--w) * 24ms) var(--ease) backwards;
	}
	.strip p {
		position: relative;
		height: 1.1em;
		margin-top: 0.375rem;
		font-size: max(0.5625rem, calc(var(--u) * 1.6));
	}
	.strip span {
		position: absolute;
	}
	footer {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		animation: fade-in 0.6s 1.5s backwards;
	}
	.drawing {
		width: calc(var(--u) * 5.4);
	}
	footer p {
		display: grid;
		gap: 0.125rem;
	}
	footer b {
		font: 430 calc(var(--u) * 3.1) / 1 var(--title);
		letter-spacing: -0.02em;
		color: var(--ink);
	}
	.who {
		justify-items: end;
		margin-left: auto;
	}
	.who span {
		display: flex;
		align-items: center;
		gap: 0.3125rem;
		color: var(--ink);
	}
	/* Side by side, where there is the width for it. */
	@container (min-aspect-ratio: 1.15) {
		.poster {
			--u: min(1.42cqh, 0.78cqw);
			display: grid;
			grid-template: auto auto auto / minmax(0, 1fr) minmax(0, 1fr);
			align-content: center;
			gap: calc(var(--u) * 4) calc(var(--u) * 9);
			max-width: none;
			max-height: none;
		}
		.front {
			grid-area: 1 / 1 / 3 / 1;
			align-self: center;
		}
		.figures {
			font-size: calc(var(--u) * 29);
		}
		.books {
			margin-top: calc(var(--u) * -6.6);
		}
		.books > div {
			width: calc(var(--u) * 10.4);
		}
		.lists {
			grid-area: 1 / 2;
		}
		dl {
			grid-area: 2 / 2;
		}
		.strip {
			grid-area: 3 / 2;
		}
		footer {
			grid-area: 3 / 1;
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
	@keyframes light {
		from {
			scale: 0.2;
			opacity: 0;
		}
	}
</style>
