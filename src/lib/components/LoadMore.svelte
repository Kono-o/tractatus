<script lang="ts">
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import { errorMessage } from '$lib/api/errors';
	import { unfold } from '$lib/motion';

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
		if (busy || error) return;
		const observer = new IntersectionObserver((entries) => entries[0].isIntersecting && void run(), {
			rootMargin: '600px'
		});
		observer.observe(node);
		return () => observer.disconnect();
	}
</script>

{#if more}
	<div class="more" {@attach watch}>
		{#if error}<p role="alert" transition:unfold>{error}</p>{/if}
		<button type="button" class="btn btn--quiet" onclick={run} disabled={busy}>
			{#if busy}<LoaderCircle class="spin" size={15} /> Loading{:else}{error ? 'Try again' : 'Load more'}{/if}
		</button>
	</div>
{/if}

<style>
	.more {
		display: grid;
		justify-items: center;
		gap: 0.5rem;
		padding: 1.5rem 0;
		color: var(--hint);
	}
</style>
