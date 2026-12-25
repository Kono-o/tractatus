<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import type { Favorite } from '$lib/api/schema';
	import BookPicker from './BookPicker.svelte';
	import Cover from './Cover.svelte';
	import Sheet from './Sheet.svelte';
	import { flip } from 'svelte/animate';
	import { swap } from '$lib/motion';

	/** Four books that say who you are. */
	let { value = $bindable() }: { value: Favorite[] } = $props();
	const MAX = 4;
	let open = $state(false);

	function add(book: Favorite) {
		value = [...value, book].slice(0, MAX);
		open = false;
	}
</script>

<div class="slots">
	{#each value as book (book.bookId)}
		<div class="slot" animate:flip={{ duration: 260 }} in:swap>
			<Cover src={book.coverUrl} title={book.title} author={book.bookAuthor} />
			<button type="button" class="remove" aria-label="Remove {book.title}" onclick={() => (value = value.filter((f) => f !== book))}><X size={13} /></button>
		</div>
	{/each}
	{#each { length: MAX - value.length }, i (i)}
		{#if i}<span class="add"></span>{:else}<button type="button" class="add" aria-label="Add a favourite book" onclick={() => (open = true)}><Plus size={20} /></button>{/if}
	{/each}
</div>

{#if open}
	<Sheet title="A favourite book" onclose={() => (open = false)} wide>
		<BookPicker onpick={add} taken={value.map((f) => f.bookId)} />
	</Sheet>
{/if}

<style>
	.slots {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 5.5rem));
		gap: 0.75rem;
	}
	.slot {
		position: relative;
	}
	.remove {
		position: absolute;
		top: -0.5rem;
		right: -0.5rem;
		display: grid;
		place-items: center;
		width: 1.625rem;
		height: 1.625rem;
		border: 1px solid var(--rule);
		border-radius: 50%;
		background: var(--card);
	}
	.add {
		display: grid;
		place-items: center;
		aspect-ratio: 2 / 3;
		border-radius: 4px;
		background: var(--surf);
		color: var(--hint);
		transition: background-color 0.2s, color 0.2s;
	}
	span.add {
		opacity: 0.5;
	}
	button.add {
		background: var(--sky-tint);
		color: var(--sky);
	}
	button.add:hover {
		background: color-mix(in srgb, var(--sky) 26%, var(--bg));
	}
	button.add :global(svg) {
		transition: rotate 0.5s var(--spring);
	}
	button.add:hover :global(svg) {
		rotate: 90deg;
	}
</style>
