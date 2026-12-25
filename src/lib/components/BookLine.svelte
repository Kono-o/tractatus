<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resizeCover } from '$lib/api/books';
	import Cover from './Cover.svelte';

	/** A book in one line: small cover, title, a quiet second line. For pickers and menus. */
	let { title, note, cover, end }: { title: string; note?: string | null; cover: string | null; end?: Snippet } = $props();
</script>

<span class="line">
	<span class="mini"><Cover src={resizeCover(cover, 'S')} {title} /></span>
	<span class="text"><b>{title}</b>{#if note}<small>{note}</small>{/if}</span>
	{@render end?.()}
</span>

<style>
	.line {
		display: grid;
		grid-template-columns: 2.25rem minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.875rem;
		width: 100%;
		text-align: left;
	}
	b,
	small {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	b {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		font: 430 1.0625rem/1.25 var(--title);
		letter-spacing: -0.012em;
	}
	small {
		white-space: nowrap;
		font: 400 0.8125rem/1.5 var(--ui);
		color: var(--hint);
	}
</style>
