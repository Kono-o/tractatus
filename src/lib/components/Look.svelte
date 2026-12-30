<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import type { Snippet } from 'svelte';

	/** One of the things that make up how the app looks: the current choice and its preview. */
	let { id, name, now, onclick, children }: { id?: string; name: string; /** What is chosen, in words. */ now: string; onclick: () => void; children: Snippet } = $props();
</script>

<button type="button" class="look" {id} {onclick}>
	<span class="says"><b>{name}</b><small>{now}</small></span>
	<span class="view">{@render children()}</span>
	<ChevronRight size={16} />
</button>

<style>
	.look {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		text-align: left;
		scroll-margin-top: calc(var(--header-h) + var(--safe-top) + 4.5rem);
	}
	.look :global(.lucide) { color: var(--hint); }
	.view {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		width: 4.5rem;
		height: 2.25rem;
		border-radius: 0.75rem;
		transition: scale 0.35s var(--spring);
	}
	.look:active .view { scale: 0.97; }
	.says { flex: 1; min-width: 0; }
	b,
	small {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	b {
		font: 520 0.9375rem/1.35 var(--ui);
		letter-spacing: -0.005em;
	}
	small {
		font: 400 0.8125rem/1.35 var(--ui);
		color: var(--hint);
	}
</style>
