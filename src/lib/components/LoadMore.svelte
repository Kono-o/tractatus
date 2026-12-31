<script lang="ts">
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { errorMessage } from '$lib/api/errors';
	import Eye from './Eye.svelte';
	import Note from './Note.svelte';

	/** Loads the next page as the end of the list approaches, with a button when that is not enough. */
	let { more, load }: { more: boolean; load: () => Promise<void> } = $props();
	let busy = $state(false);
	let error = $state('');

	async function run() {
		if (busy || !more) return;
		busy = true;
		error = '';
		try {
			await load();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	function watch(node: HTMLElement) {
		// Re-created after each page (it depends on `busy`), so a short page keeps loading.
		if (busy || error || typeof IntersectionObserver === 'undefined') return;
		const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && void run(), {
			rootMargin: '600px'
		});
		observer.observe(node);
		return () => observer.disconnect();
	}
</script>

{#if more}
	<div class="more" {@attach watch}>
		<Note of={error} />
		<button type="button" class="btn btn--quiet" onclick={run} disabled={busy}>
			{#if busy}<Eye open={1} from={0} mood="reading" size={18} /> Loading{:else}{#if error}<RotateCcw size={15} />Try again{:else}Load more{/if}{/if}
		</button>
	</div>
{/if}

<style>
	.more {
		display: grid;
		justify-items: center;
		gap: 0.5rem;
		padding: 1rem 0;
		color: var(--hint);
	}
</style>
