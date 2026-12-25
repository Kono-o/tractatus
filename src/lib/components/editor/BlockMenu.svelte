<script lang="ts" module>
	import type { Component } from 'svelte';

	export interface Block {
		label: string;
		hint: string;
		/** Other words for it, and the markdown that does the same. */
		also: string;
		keys?: string;
		icon: Component<any>;
		run: () => void;
	}
</script>

<script lang="ts">
	import { anchored } from '$lib/anchored';
	import { swap } from '$lib/motion';

	/** What can be put into an essay. The editor keeps the focus, so it passes the keys along. */
	let { blocks, query, rect, onpick, onclose }: { blocks: Block[]; query: string; rect: DOMRect | null; onpick: (block: Block) => void; onclose: () => void } = $props();

	const shown = $derived.by(() => {
		const wanted = query.toLowerCase();
		if (!wanted) return blocks;
		const starts = (text: string) => text.toLowerCase().split(' ').some((w) => w.startsWith(wanted));
		return [...blocks.filter((b) => starts(b.label)), ...blocks.filter((b) => !starts(b.label) && starts(b.also))];
	});
	let at = $state(0);
	const current = $derived(Math.min(at, shown.length - 1));

	export function key(event: KeyboardEvent): boolean {
		if (event.key === 'Escape') onclose();
		else if (!shown.length) return false;
		else if (event.key === 'ArrowDown') at = (current + 1) % shown.length;
		else if (event.key === 'ArrowUp') at = (current - 1 + shown.length) % shown.length;
		else if (event.key === 'Enter' || event.key === 'Tab') onpick(shown[current]);
		else return false;
		return true;
	}
	$effect(() => {
		void query;
		at = 0;
	});
</script>

<svelte:window onpointerdown={(e) => !(e.target as HTMLElement).closest('.blocks, .insert') && onclose()} />

{#if shown.length}
	<div class="blocks" role="listbox" aria-label="Insert" out:swap|global={{ duration: 110, y: 4 }} {@attach anchored(rect, 'below')}>
		{#each shown as block, i (block.label)}
			{const Icon = $derived(block.icon)}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<div
				role="option"
				tabindex="-1"
				aria-selected={i === current}
				{@attach (node) => {
					if (i === current) node.scrollIntoView({ block: 'nearest' });
				}}
				onpointermove={() => (at = i)}
				onmousedown={(e) => e.preventDefault()}
				onclick={() => onpick(block)}
			>
				<i class="tile"><Icon size={17} strokeWidth={1.75} /></i><span>{block.label}<small>{block.hint}</small></span>{#if block.keys}<kbd>{block.keys}</kbd>{/if}
			</div>
		{/each}
	</div>
{/if}

<style>
	.blocks {
		position: fixed;
		z-index: 30;
		visibility: hidden;
		width: 19rem;
		max-width: calc(100vw - 1rem);
		max-height: min(22rem, 45dvh);
		padding: 0.4375rem;
		animation: rise-in 0.22s var(--ease);
		scrollbar-width: thin;
		overflow-y: auto;
		overscroll-behavior: contain;
		border: 1px solid var(--rule);
		border-radius: 1.25rem;
		background: var(--card);
		box-shadow: var(--shadow);
	}
	[role='option'] {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.375rem 0.75rem 0.375rem 0.375rem;
		border-radius: 0.9375rem;
		font: 520 0.875rem/1.3 var(--ui);
		transition: background-color 0.12s;
		cursor: pointer;
	}
	[aria-selected='true'] .tile {
		background: var(--lilac-tint);
		color: var(--lilac);
	}
	[aria-selected='true'] {
		background: var(--surf);
	}
	small {
		display: block;
		font-weight: 400;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	kbd {
		margin-left: auto;
		font: 0.75rem var(--mono);
		color: var(--hint);
	}
</style>
