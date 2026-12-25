<script lang="ts" module>
	import type { Component } from 'svelte';
	import type { AuthorRef } from '$lib/api/schema';

	export interface Block {
		/** Tells apart two with the same name. */
		key?: string;
		label: string;
		hint: string;
		/** Other words for it, and the markdown that does the same. */
		also: string;
		keys?: string;
		icon?: Component<any>;
		/** A cover, or a reader, in place of the icon. */
		image?: string | null;
		person?: AuthorRef;
		danger?: boolean;
		run: () => void;
	}
</script>

<script lang="ts">
	import { anchored } from '$lib/anchored';
	import { swap } from '$lib/motion';
	import Avatar from '../Avatar.svelte';

	/** What can be put into an essay. The editor keeps the focus, so it passes the keys along. */
	let {
		blocks,
		query = '',
		rect,
		label = 'Insert',
		note = '',
		onpick,
		onclose
	}: {
		blocks: Block[];
		/** Leave out when the blocks are already the answer to what was typed. */
		query?: string;
		rect: DOMRect | null;
		label?: string;
		/** Said while there is nothing to choose from. */
		note?: string;
		onpick: (block: Block) => void;
		onclose: () => void;
	} = $props();

	const shown = $derived.by(() => {
		const wanted = query.toLowerCase().trimEnd();
		if (!wanted) return blocks;
		const starts = (text: string) => text.toLowerCase().startsWith(wanted) || text.toLowerCase().split(' ').some((w) => w.startsWith(wanted));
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
		void [query, blocks];
		at = 0;
	});
</script>

<svelte:window onpointerdown={(e) => !(e.target as HTMLElement).closest('.blocks, [data-opens-blocks]') && onclose()} />

{#if shown.length}
	<div class={['blocks', { plain: !shown.some((b) => b.hint), many: shown.length > 7 }]} role="listbox" aria-label={label} out:swap|global={{ duration: 110, y: 4 }} {@attach anchored(rect, 'below')}>
		{#each shown as block, i (block.key ?? block.label)}
			{const Icon = $derived(block.icon)}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<div
				role="option"
				tabindex="-1"
				aria-selected={i === current}
				class={{ danger: block.danger }}
				{@attach (node) => {
					if (i === current) node.scrollIntoView({ block: 'nearest' });
				}}
				onpointermove={() => (at = i)}
				onmousedown={(e) => e.preventDefault()}
				onclick={() => onpick(block)}
			>
				{#if block.person}<Avatar of={block.person} size={34} />
				{:else if block.image}<img src={block.image} alt="" referrerpolicy="no-referrer" />
				{:else if Icon}<i class="tile"><Icon size={17} strokeWidth={1.75} /></i>{/if}<span>{block.label}{#if block.hint}<small>{block.hint}</small>{/if}</span>{#if block.keys}<kbd>{block.keys}</kbd>{/if}
			</div>
		{/each}
	</div>
{:else if note}
	<p class="blocks" out:swap|global={{ duration: 110, y: 4 }} {@attach anchored(rect, 'below')}>{note}</p>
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
	p.blocks {
		width: auto;
		padding: 0.625rem 1rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.plain {
		width: 13rem;
	}
	img {
		flex: none;
		width: 1.625rem;
		height: 2.25rem;
		margin-inline: 0.3125rem;
		object-fit: cover;
		border-radius: 3px;
		background: var(--surf);
	}
	span {
		min-width: 0;
	}
	span,
	small {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.danger,
	.danger .tile {
		color: var(--danger) !important;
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
	/* On a phone the names say enough, two to a row, so that most of them show above the keyboard. */
	@media (max-width: 599px) {
		.many {
			display: grid;
			grid-template-columns: 1fr 1fr;
			width: calc(100vw - 1rem);
			max-height: min(21rem, 48dvh);
		}
		.many :is(small, kbd) {
			display: none;
		}
	}
</style>
