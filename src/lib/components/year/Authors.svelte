<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import type { Portrait } from '$lib/api/portraits';
	import { count } from '$lib/format';
	import { legible } from '$lib/poster';
	import { cloth, stamp } from '$lib/slides';
	import { dress } from '$lib/spine';
	import Spine from '../Spine.svelte';
	import Drawn from './Drawn.svelte';
	import Duo from './Duo.svelte';
	import Fan from './Fan.svelte';

	/** The one read most, on a stamp in front of their books, and who came after, each with theirs. */
	let { y, faces, inks }: { y: Year; faces: readonly Portrait[]; inks: readonly string[] } = $props();
	const faceOf = (author: string) => faces.find(({ name }) => name === author)?.src;
	const top = $derived(y.books.topAuthors[0]);
	const after = $derived(y.books.topAuthors.slice(1, 5));
	const own = $derived(faceOf(top.author));
</script>

<div class={['authors', { alone: after.length < 2 }]}>
	<div class={['fan', { posted: own }]}>
		<div class="held"><Fan books={top.covers} /></div>
		{#if own}<div class="stamp"><Drawn thing={stamp(top.author, count(top.books, 'book'), inks[0])}>{#snippet face()}<Duo src={own} ink={inks[0]} />{/snippet}</Drawn></div>{/if}
	</div>
	{#if after.length > 1}
		<ol start={2}>
			{#each after as { author, books, covers }, i (author)}
				<li style:--i={i}><i>{i + 2}</i><span class="small" style:--cloth={cloth(inks[(i + 1) % 3])} style:color={legible(cloth(inks[(i + 1) % 3]))} aria-hidden="true">{#if faceOf(author)}<Duo src={faceOf(author)!} ink={inks[(i + 1) % 3]} />{:else}{author[0]}{/if}</span><span class="name">{author}</span><span class="own" aria-hidden="true">{#each covers.slice(0, 5) as { bookId, title, coverUrl }, k (`${bookId} ${k}`)}<span data-book={bookId} style:height="{(dress(title).tall * 100).toFixed(0)}%"><Spine {title} src={coverUrl} plain /></span>{/each}</span><b>{books}</b></li>
			{/each}
		</ol>
	{/if}
</div>

<style>
	.authors {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template: minmax(0, 1fr) auto / minmax(0, 1fr);
		gap: 0.75rem;
	}
	.alone {
		grid-template-rows: minmax(0, 1fr);
	}
	.fan {
		position: relative;
		container-type: size;
	}
	.held {
		position: absolute;
		inset: 0;
		container-type: size;
	}
	/* The books make room for whoever wrote them. */
	.posted .held {
		inset: -9cqh -3cqw -3cqh 24cqw;
	}
	.stamp {
		position: absolute;
		left: 2cqw;
		bottom: 3cqh;
		width: min(50cqw, 70cqh);
		animation: stuck 0.5s 1s var(--ease) backwards;
	}
	.small {
		flex: none;
		width: 1.875rem;
		height: 2.125rem;
		display: grid;
		grid-template: 100% / 100%;
		place-items: center;
		border: 2px solid #fbfaff;
		border-radius: 2px;
		background: var(--cloth);
		font: 440 1.25rem/1 var(--title);
	}
	@keyframes stuck {
		from {
			opacity: 0;
			scale: 1.4;
		}
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding-block: 0.1875rem;
		font: 430 1.1875rem/1.25 var(--title);
		letter-spacing: -0.015em;
		animation: rise-in 0.6s calc(1s + var(--i) * 0.11s) var(--ease) backwards;
	}
	i,
	b {
		font: 540 0.9375rem/1 var(--ui);
		font-variant-numeric: tabular-nums;
		color: var(--muted);
	}
	i {
		width: 0.75rem;
	}
	b {
		min-width: 0.75rem;
		text-align: right;
	}
	.name {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.own {
		display: flex;
		align-items: flex-end;
		gap: 1px;
		height: 1.75rem;
	}
	.own > span {
		width: 0.4375rem;
	}
	@media (max-height: 640px) {
		li:nth-child(n + 3) {
			display: none;
		}
	}
	@media (min-width: 860px) {
		ol {
			width: min(100%, 28rem);
			margin-inline: auto;
		}
		li {
			font-size: 1.375rem;
			padding-block: 0.3125rem;
		}
		.own {
			height: 2.25rem;
		}
		.own > span {
			width: 0.5625rem;
		}
	}
</style>
