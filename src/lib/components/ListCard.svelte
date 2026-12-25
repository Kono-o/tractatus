<script lang="ts">
	import Lock from '@lucide/svelte/icons/lock';
	import type { BookList } from '$lib/api/schema';
	import { resizeCover } from '$lib/api/books';
	import { count } from '$lib/format';
	import { listHref } from '$lib/links';
	import Cover from './Cover.svelte';

	/** A list as a fan of its first covers. */
	let { list, byline = true, href }: { list: BookList; byline?: boolean; href?: string } = $props();
</script>

<a href={href ?? listHref(list.author.username, list.slug)}>
	<span class="fan">
		{#each list.preview.slice(0, 5) as book, i (i)}<span style:--offset={i - (Math.min(list.preview.length, 5) - 1) / 2}><Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} /></span>{/each}
		{#if !list.preview.length}<i></i>{/if}
	</span>
	<b>{list.title}</b>
	<small>{#if !list.isPublic}<Lock size={11} aria-label="Private" />{/if}{count(list.bookCount, 'book')}{byline ? ` · ${list.author.username}` : ''}</small>
</a>

<style>
	a {
		display: block;
		min-width: 0;
	}
	.fan {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr)) 1.25rem;
		margin-bottom: 0.75rem;
	}
	.fan > span {
		position: relative;
		width: calc(100% + 1.25rem);
	}
	.fan > :nth-child(1) { z-index: 5; }
	.fan > :nth-child(2) { z-index: 4; }
	.fan > :nth-child(3) { z-index: 3; }
	.fan > :nth-child(4) { z-index: 2; }
	i {
		grid-column: 1 / -1;
		aspect-ratio: 5 / 2;
		border: 1px dashed var(--feed-rule);
		border-radius: 4px;
	}
	b {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		font: 400 1.0625rem/1.3 var(--dm);
	}
	a:hover b {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}
	small {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		margin-top: 0.125rem;
		font-size: 0.75rem;
		color: var(--hint);
	}
	@media (prefers-reduced-motion: no-preference) {
		.fan > span {
			transform-origin: bottom center;
			transition: transform 300ms var(--ease);
		}
		a:focus-visible .fan > span {
			transform: translateY(-3px) rotate(calc(var(--offset) * 2deg));
		}
		@media (hover: hover) {
			a:hover .fan > span {
				transform: perspective(600px) translateY(-3px) rotateY(-7deg) rotate(calc(var(--offset) * 2deg));
			}
		}
		a:active .fan > span { transform: scale(.97); }
	}
</style>
