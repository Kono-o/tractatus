<script lang="ts">
	import type { Year } from '$lib/api/schema';
	import { count } from '$lib/format';
	import { seal, tape } from '$lib/slides';
	import EssayCover from '../EssayCover.svelte';
	import Drawn from './Drawn.svelte';

	/** The essay of theirs that was liked best, on top of the others. Before there is one, an empty page. */
	let { y, inks }: { y: Year; inks: readonly string[] } = $props();
	const top = $derived(y.essays.loved ?? y.essays.longest);
	const loved = $derived(y.essays.loved);
	const under = $derived(Math.min(4, y.essays.published - 1));
	/** Where the lines of its first page end, as those of paragraphs do. */
	const LINES = [96, 100, 94, 98, 61, 0, 99, 95, 100, 92, 97, 44, 0, 98, 93, 100, 96, 90, 72, 0, 97, 99, 94, 58];
</script>

{#if top}
	<div class="desk">
		{#each { length: under }, i (i)}<div class="sheet" style:--turn="{[-5, 4, -9, 8][i]}deg" style:--i={under - i}></div>{/each}
		<div class="sheet top">
			{#if loved?.cover}<div class="cover"><EssayCover cover={loved.cover} sizes="24rem" eager /></div>{/if}
			<b>{top.title}</b>
			<p>{#if loved?.likeCount}{count(loved.likeCount, 'like')}{loved.commentCount ? `, ${count(loved.commentCount, 'comment')}` : ''}{:else}{count(top.wordCount, 'word')}{/if}</p>
			<div class="lines">{#each LINES as long, i (i)}<i style:width="{long}%" style:--i={i}></i>{/each}</div>
		</div>
		<div class="sheet on"><div class="tape"><Drawn thing={tape(inks[2])} /></div>{#if loved?.likeCount}<div class="seal"><Drawn thing={seal(loved.likeCount.toLocaleString('en-GB'), inks[0], 'liked')} /></div>{/if}</div>
	</div>
{:else}
	<div class="desk"><div class="sheet" style:--turn="5deg" style:--i={1}></div><div class="sheet top"><em></em></div></div>
{/if}

<style>
	.desk {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
	}
	.sheet {
		grid-area: 1 / 1;
		width: min(78cqw, 68cqh);
		height: min(104cqw, 90cqh);
		border-radius: 0.375rem;
		background: var(--creases) 0 0 / 30rem, #cdc9c1;
		rotate: var(--turn, 0deg);
		animation: lay 0.8s calc(0.2s + (4 - var(--i, 0)) * 80ms) var(--ease) backwards, stir 6s calc(var(--i, 0) * -1.4s) ease-in-out infinite alternate;
	}
	.sheet:nth-child(even) {
		background: var(--creases) 5rem 9rem / 30rem, #dedad2;
	}
	.sheet.top {
		display: flex;
		flex-direction: column;
		rotate: -1.5deg;
		padding: 7cqmin 7cqmin 0;
		background: var(--creases) 11rem 4rem / 30rem, #f7f5f0;
		color: #17150f;
		overflow: hidden;
	}
	/* What lies on it. */
	.sheet.on {
		position: relative;
		rotate: -1.5deg;
		background: none;
		pointer-events: none;
	}
	.tape {
		position: absolute;
		top: -3%;
		left: 33%;
		width: 34%;
	}
	.seal {
		position: absolute;
		right: -6%;
		bottom: 6%;
		width: 31%;
		animation: stuck 0.45s 1.5s var(--ease) backwards;
	}
	@keyframes stuck {
		from {
			opacity: 0;
			scale: 1.5;
		}
	}
	/* Where the first word goes. */
	em {
		width: 2px;
		height: clamp(1.75rem, 9cqmin, 2.75rem);
		background: #17150f;
		animation: wait 1.1s steps(2, jump-none) infinite alternate;
	}
	@keyframes wait {
		to {
			opacity: 0;
		}
	}
	.cover {
		position: relative;
		flex: none;
		height: 32%;
		margin: -7cqmin -7cqmin 6cqmin;
	}
	.cover :global(.essay-cover) {
		position: absolute;
		inset: 0;
	}
	b {
		font: 460 clamp(1.375rem, 7.4cqmin, 2.25rem) / 1.08 var(--title);
		letter-spacing: -0.02em;
		text-wrap: balance;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		overflow: hidden;
		flex: none;
	}
	p {
		margin: 0.5rem 0 1.25rem;
		font: 520 0.875rem/1.3 var(--ui);
		color: #676258;
	}
	.lines {
		display: grid;
		gap: 2.1cqmin;
	}
	i {
		height: 1.1cqmin;
		border-radius: 1px;
		background: #d2cec5;
		transform-origin: left;
		animation: write 0.35s calc(0.8s + var(--i) * 0.11s) linear backwards;
	}
	@keyframes stir {
		from {
			translate: 0 -0.25rem;
		}
		to {
			translate: 0.1875rem 0.25rem;
		}
	}
	@keyframes lay {
		from {
			opacity: 0;
			transform: translateY(30cqh) rotate(9deg);
		}
	}
	@keyframes write {
		from {
			transform: scaleX(0);
		}
	}
</style>
