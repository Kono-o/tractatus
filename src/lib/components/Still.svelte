<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import type { Ref } from '$lib/api/schema';
	import { dyed, moodOf } from '$lib/stores/hues.svelte';
	import Banner from './Banner.svelte';
	import Cover from './Cover.svelte';
	import EssayCover from './EssayCover.svelte';
	import Marble from './Marble.svelte';

	/**
	 * A thing lying on marbled paper in its own colours, like on the pictures that go with a link
	 * (server/og.ts): a book, a few of them, the first page of an essay. A reader has the paper alone. It fills what it is put
	 * in, down to the size of a thumbnail. With `whole` a passage can be read, and it is as high as that takes.
	 */
	let { of, whole = false, sizes = '20rem' }: { of: Exclude<Ref, { gone: true }>; whole?: boolean; /** How wide it will be, for a photograph. */ sizes?: string } = $props();

	const passage = $derived(of.kind === 'comment' ? of.body : 'quote' in of ? of.quote : null);
	const photo = $derived(of.kind === 'essay' ? of.cover : null);
	const books = $derived(of.kind === 'list' ? (of.covers?.length ? of.covers : [{ title: of.title, coverUrl: of.coverUrl }]).slice(0, 4) : []);
	const bound = $derived(of.kind === 'book' || of.kind === 'log' || of.kind === 'list');
	const mood = $derived(bound ? moodOf(of) : undefined);
</script>

<span class={['still', { whole: whole && passage }]} aria-hidden={!passage}>
	<span class="paper">
		{#if photo}<EssayCover cover={photo} {sizes} />
		{:else if bound}{#if mood}<Marble seed={of.kind === 'book' ? of.bookId : 'id' in of ? of.id : ''} dye={dyed(mood)} />{/if}
		{:else if 'author' in of}<Banner of={of.author} from="50% 50%" />{/if}
	</span>
	{#if passage && whole}<span class="slip">{passage}</span>
	{:else if of.kind === 'book' || of.kind === 'log'}<span class="book"><Cover src={resizeCover(of.coverUrl, 'M')} title={of.title} author={of.bookAuthor} /></span>
	{:else if of.kind === 'list'}
		<span class="fan" style:--n={books.length}>{#each books as book, i (i)}<span style:--at={i - (books.length - 1) / 2} style:z-index={books.length - i}><Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} /></span>{/each}</span>
	{:else if passage || (of.kind === 'essay' && !photo)}
		<span class="leaf under"></span><span class="leaf"><span>{passage ?? (of.kind === 'essay' ? of.excerpt : '')}</span></span>
	{/if}
</span>

<style>
	.still {
		--cream: #f8f4ec;
		--print: #1d1a17;
		position: relative;
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: inherit;
		background: var(--raised);
		container-type: size;
	}
	.still.whole {
		height: auto;
		container-type: inline-size;
	}
	.paper {
		position: absolute;
		inset: 0;
	}
	.still > :not(.paper) {
		position: relative;
	}
	.book {
		width: min(53cqh, 62cqw);
		transition: transform 0.5s var(--spring);
	}
	/* A handful of books, each a little over the next. */
	.fan {
		--w: min(44cqh, calc(130cqw / (var(--n) + 1)));
		display: flex;
		justify-content: center;
	}
	.fan > span {
		width: var(--w);
		margin-inline: calc(var(--w) * -0.13);
		transform: translateY(calc(var(--at) * var(--at) * 1.4cqh)) rotate(calc(var(--at) * 5deg));
		transition: transform 0.5s var(--spring);
	}
	.fan > span:only-child {
		width: min(53cqh, 62cqw);
	}
	/* A page that goes on below the edge. */
	.still > .leaf {
		position: absolute;
		inset: 15cqh 13cqw 0;
		overflow: hidden;
		padding: 7.5cqw 8cqw 0;
		border-radius: 2.4cqw 2.4cqw 0 0;
		background: var(--cream);
		box-shadow: 0 1px 4px rgb(0 0 0 / 0.2), 0 6px 22px rgb(0 0 0 / 0.3);
		font: 400 clamp(0.8125rem, 5.3cqw, 1.0625rem) / 1.42 var(--text);
		text-align: left;
		color: var(--print);
		transition: transform 0.5s var(--ease);
	}
	.still > .under {
		inset: 10cqh 17cqw 0;
		box-shadow: none;
		opacity: 0.55;
	}
	.leaf::after {
		content: '';
		position: absolute;
		inset: auto 0 0;
		height: 32cqh;
		background: linear-gradient(to top, var(--cream) 10%, transparent);
	}
	/* Too small to be read, so there are only lines. */
	@container (max-width: 6rem) {
		.leaf > span {
			display: none;
		}
		.still > .leaf:not(.under) {
			background: linear-gradient(var(--cream) 8cqh, transparent 0), repeating-linear-gradient(#1d1a1759 0 1px, transparent 0 8.5cqh) 50% 0 / 54cqw 100% no-repeat, var(--cream);
		}
		.leaf::after {
			display: none;
		}
	}
	.slip {
		justify-self: stretch;
		margin: 1.125rem;
		padding: 0.875rem 1rem 0.9375rem;
		border-radius: 0.625rem;
		background: var(--cream);
		box-shadow: 0 1px 4px rgb(0 0 0 / 0.2), 0 6px 22px rgb(0 0 0 / 0.3);
		color: var(--print);
	}
	.slip {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 9;
		line-clamp: 9;
		overflow: clip;
		overflow-clip-margin: 0;
		font: 400 1.0625rem/1.42 var(--text);
		text-align: left;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	/* It is picked up a little when whatever it belongs to is pointed at. */
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		:global(a:hover) .still .book {
			transform: translateY(-1.5cqh) rotate(-1.5deg);
		}
		:global(a:hover) .still .fan > span {
			transform: translateY(calc(var(--at) * var(--at) * 1.4cqh - 1.5cqh)) rotate(calc(var(--at) * 7.5deg));
		}
		:global(a:hover) .still .leaf:not(.under) {
			transform: translateY(-1.5cqh);
		}
	}
</style>
