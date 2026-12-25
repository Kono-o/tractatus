<script lang="ts">
	import { coverUrl } from '$lib/api/books';
	import { auth } from '$lib/api/auth.svelte';
	import type { Favorite } from '$lib/api/schema';
	import { diary } from '$lib/stores/diary.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import BookPicker from './BookPicker.svelte';
	import Sheet from './Sheet.svelte';

	let { title, onpick }: { title: string; onpick: (book: Favorite) => void } = $props();

	$effect(() => void diary.need(auth.userId));

	// What someone is about to log is usually what they are reading, or was next in line.
	const suggested = $derived(
		[...diary.reading, ...shelf.items.map((b) => ({ bookId: b.bookId, title: b.title, bookAuthor: b.bookAuthor, coverUrl: coverUrl(b.coverI, 'M') }))].slice(0, 12)
	);

	function pick(book: Favorite) {
		// Closing takes the props away with it.
		const then = onpick;
		dialogs.pick = null;
		then(book);
	}
</script>

<Sheet {title} onclose={() => (dialogs.pick = null)} wide>
	<BookPicker onpick={pick} {suggested} suggestedLabel="From your shelf and what you are reading" />
</Sheet>
