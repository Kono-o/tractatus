<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import type { Year } from '$lib/api/schema';
	import { buzz } from '$lib/touch';
	import Cover from '../Cover.svelte';

	/** Three authors to choose from, and one of them is the answer. It shows for a moment before the slide goes on. */
	let { y, among, right, ontold }: { y: Year; among: string[]; right: string; ontold: (guess: string) => void } = $props();
	let chosen = $state<string | null>(null);
	const book = (author: string) => y.books.topAuthors.find((a) => a.author === author)!.covers[0];
	function choose(author: string) {
		if (chosen) return;
		chosen = author;
		buzz(author === right ? 'done' : 'tap');
		setTimeout(() => ontold(author), 1100);
	}
</script>

<div class="guess" role="group" aria-label="Authors">
	{#each among.map((author) => ({ author, ...book(author) })) as { author, bookId, title, bookAuthor, coverUrl }, i (author)}
		<button type="button" style:--i={i} class={{ right: chosen && author === right, wrong: chosen === author && author !== right, out: chosen && author !== right && author !== chosen }} aria-pressed={chosen === author} onclick={() => choose(author)}>
			<span class="book" data-book={bookId}><Cover src={resizeCover(coverUrl, 'M')} {title} author={bookAuthor} eager /></span><b>{author}</b>
		</button>
	{/each}
</div>

<style>
	.guess {
		position: absolute;
		inset: 0;
		display: grid;
		align-content: center;
		gap: 0.75rem;
	}
	button {
		display: flex;
		align-items: center;
		gap: 1.125rem;
		padding: 0.875rem 1.125rem;
		border-radius: 1.25rem;
		background: var(--btn);
		color: var(--ink);
		text-align: left;
		transition: background-color 0.3s, color 0.3s, opacity 0.3s, scale 0.35s var(--spring);
		animation: rise-in 0.6s calc(0.2s + var(--i) * 0.09s) var(--ease) backwards;
	}
	button:active {
		scale: 0.98;
	}
	.book {
		flex: none;
		width: min(3.5rem, 9cqh);
	}
	b {
		font: 430 1.5rem/1.1 var(--title);
		letter-spacing: -0.025em;
	}
	.right {
		background: #fff;
		color: #000;
	}
	.wrong,
	.out {
		opacity: 0.45;
	}
	@media (min-width: 860px) {
		.guess {
			width: min(100%, 30rem);
			margin-inline: auto;
		}
		b {
			font-size: 1.75rem;
		}
	}
</style>
