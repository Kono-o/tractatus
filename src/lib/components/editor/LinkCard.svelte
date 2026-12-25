<script lang="ts">
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Unlink from '@lucide/svelte/icons/unlink';
	import { anchored } from '$lib/anchored';
	import { swap } from '$lib/motion';

	/** Where the link under the cursor goes. */
	let { href, rect, onedit, onremove }: { href: string; rect: DOMRect | null; onedit: () => void; onremove: () => void } = $props();
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div onmousedown={(e) => e.preventDefault()} out:swap|global={{ duration: 110, y: 4 }} {@attach anchored(rect, 'below')}>
	<a {href} target="_blank" rel="noopener noreferrer" title="Open"><span>{href.replace(/^https?:\/\/(www\.)?/, '')}</span><ExternalLink size={13} /></a>
	<button type="button" aria-label="Edit link" title="Edit" onclick={onedit}><Pencil size={14} /></button>
	<button type="button" aria-label="Remove link" title="Remove" onclick={onremove}><Unlink size={14} /></button>
</div>

<style>
	div {
		position: fixed;
		z-index: 13;
		visibility: hidden;
		display: flex;
		align-items: center;
		max-width: min(22rem, calc(100vw - 1rem));
		padding: 0.25rem;
		animation: rise-in 0.2s var(--ease);
		border: 1px solid var(--rule);
		border-radius: 99px;
		background: var(--card);
		box-shadow: var(--shadow);
		font-size: 0.8125rem;
	}
	a {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		min-width: 0;
		padding-inline: 0.875rem 0.625rem;
		color: var(--muted);
	}
	a:hover {
		color: var(--ink);
	}
	span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	a > :global(svg) {
		flex: none;
	}
	button {
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		flex: none;
		border-radius: 50%;
		transition: background-color 0.2s, color 0.2s;
		color: var(--hint);
	}
	button:hover {
		background: var(--surf);
		color: var(--ink);
	}
</style>
