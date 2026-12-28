<script lang="ts">
	import type { YearBook } from '$lib/api/schema';
	import Shelf from '../Shelf.svelte';

	/** All of the year's books on their shelves in the order they were read, with the best of them turned to the front. */
	let { books, best }: { books: YearBook[]; best: YearBook[] } = $props();
	const some = $derived(books.slice(0, 84).toReversed());
	const liked = $derived(new Set(best.slice(0, Math.max(1, Math.floor(some.length / 7))).map(({ bookId }) => bookId)));
</script>

<div class="books"><Shelf books={some} faced={(book) => liked.has(book.bookId)} most={some.length < 14 ? 220 : 190} gap={26} lasts={1700} /></div>

<style>
	.books {
		position: absolute;
		inset: 0;
		padding-bottom: 6px;
	}
</style>
