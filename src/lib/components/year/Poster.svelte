<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import type { Year } from '$lib/api/schema';
	import { figuresOf, thinkerOf } from '$lib/year';
	import Avatar from '../Avatar.svelte';
	import Cover from '../Cover.svelte';
	import Emblem from './Emblem.svelte';

	/** The whole year on one sheet. */
	let { y }: { y: Year } = $props();
	const thinker = $derived(thinkerOf(y));
	const books = $derived((y.books.best.length ? y.books.best : y.books.all).slice(0, 5));
</script>

<div class="poster">
	<header><Avatar of={y.reader} size={34} eager /><span>@{y.reader.username}</span><b>{y.year}</b></header>
	{#if books.length}<div class="books">{#each books as { bookId, title, bookAuthor, coverUrl }, i (`${bookId} ${i}`)}<div style:--i={i}><Cover src={resizeCover(coverUrl, 'M')} {title} author={bookAuthor} eager /></div>{/each}</div>{/if}
	<dl>
		{#each figuresOf(y) as [value, label], i (label)}<div style:--i={i}><dt>{label}</dt><dd>{value}</dd></div>{/each}
	</dl>
	{#if thinker}<footer><span class="drawing"><Emblem of={thinker.id} delay={1100} /></span><p>{thinker.kind}<b>{thinker.name}</b></p></footer>{/if}
</div>

<style>
	.poster {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: clamp(1.125rem, 3.6cqh, 2rem);
		width: 100%;
		max-width: 27rem;
		height: 100%;
		margin-inline: auto;
	}
	header {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		font: 480 1.1875rem/1 var(--title);
	}
	header b {
		margin-left: auto;
		font: 440 2.75rem/0.8 var(--title);
		font-variant-numeric: lining-nums;
		letter-spacing: -0.04em;
	}
	.books {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 0.625rem;
	}
	.books > div {
		animation: rise-in 0.6s calc(0.2s + var(--i) * 70ms) var(--ease) backwards;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: clamp(0.75rem, 2.6cqh, 1.375rem) 1rem;
	}
	dl > div {
		display: flex;
		flex-direction: column-reverse;
		gap: 0.25rem;
		animation: rise-in 0.6s calc(0.5s + var(--i) * 70ms) var(--ease) backwards;
	}
	dt {
		font: 500 0.875rem/1.2 var(--ui);
		color: var(--muted);
	}
	dd {
		font: 420 clamp(1.875rem, 6.2cqh, 2.875rem) / 0.95 var(--title);
		font-variant-numeric: lining-nums;
		letter-spacing: -0.035em;
	}
	footer {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		animation: fade-in 0.6s 1s backwards;
	}
	.drawing {
		width: 3.25rem;
	}
	footer p {
		display: grid;
		gap: 0.1875rem;
		font: 500 0.875rem/1.2 var(--ui);
		color: var(--muted);
	}
	footer b {
		font: 440 1.5rem/1 var(--title);
		letter-spacing: -0.02em;
		color: var(--ink);
	}
	@media (min-width: 860px) {
		.poster {
			display: grid;
			grid-template: auto auto auto / minmax(0, 0.8fr) minmax(0, 1fr);
			align-content: center;
			gap: 2.5rem 5rem;
			max-width: 66rem;
		}
		header {
			flex-wrap: wrap;
			align-self: end;
			font-size: 1.5rem;
			grid-area: 1 / 1 / 3 / 1;
		}
		header b {
			flex-basis: 100%;
			margin: 0.12em 0 0 -0.04em;
			font-size: 11rem;
		}
		.books {
			grid-area: 1 / 2;
			gap: 1rem;
		}
		dl {
			grid-area: 2 / 2 / 4 / 2;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 1.75rem 1rem;
		}
		dt {
			font-size: 1rem;
		}
		dd {
			font-size: 3.25rem;
		}
		footer {
			grid-area: 3 / 1;
		}
		.drawing {
			width: 5rem;
		}
		footer p {
			font-size: 1rem;
		}
	}
</style>
