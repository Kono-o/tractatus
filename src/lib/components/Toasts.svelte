<script lang="ts">
	import type { Component } from 'svelte';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fly } from 'svelte/transition';
	import Ban from '@lucide/svelte/icons/ban';
	import BookCheck from '@lucide/svelte/icons/book-check';
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import Check from '@lucide/svelte/icons/check';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import Copy from '@lucide/svelte/icons/copy';
	import Feather from '@lucide/svelte/icons/feather';
	import FileCheck from '@lucide/svelte/icons/file-check';
	import Flag from '@lucide/svelte/icons/flag';
	import Hourglass from '@lucide/svelte/icons/hourglass';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import LibraryBig from '@lucide/svelte/icons/library-big';
	import Link2 from '@lucide/svelte/icons/link-2';
	import List from '@lucide/svelte/icons/list';
	import LogOut from '@lucide/svelte/icons/log-out';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Trophy from '@lucide/svelte/icons/trophy';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import UserRoundCheck from '@lucide/svelte/icons/user-round-check';
	import Wifi from '@lucide/svelte/icons/wifi';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import { toasts, type Mark, type Toast } from '$lib/stores/toasts.svelte';
	import { spark } from '$lib/touch';

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const MARKS: Record<Mark, [icon: Component<any>, hue: string]> = {
		done: [Check, 'sage'],
		book: [BookCheck, 'butter'],
		shelf: [LibraryBig, 'sage'],
		link: [Link2, 'sky'],
		copied: [Copy, 'sky'],
		gone: [Trash2, 'rose'],
		kept: [Bookmark, 'lilac'],
		pen: [PenLine, 'lilac'],
		published: [Feather, 'lilac'],
		back: [Undo2, 'sky'],
		list: [List, 'apricot'],
		added: [Plus, 'apricot'],
		file: [FileCheck, 'sky'],
		person: [UserRoundCheck, 'rose'],
		blocked: [Ban, 'apricot'],
		key: [KeyRound, 'butter'],
		out: [LogOut, 'sky'],
		flag: [Flag, 'apricot'],
		goal: [Trophy, 'butter'],
		online: [Wifi, 'sage'],
		error: [CircleAlert, 'danger'],
		offline: [WifiOff, 'sky'],
		wait: [Hourglass, 'butter']
	};

	/** Pushed aside with a thumb. */
	let pushed = $state<{ id: number; from: number; by: number } | null>(null);
	function drop(event: PointerEvent) {
		if (!pushed) return;
		const { id, by } = pushed;
		pushed = null;
		toasts.release();
		if (event.type === 'pointerup' && Math.abs(by) > 72) toasts.dismiss(id);
	}

	/** Once it has arrived, or they would start from below the screen. */
	const celebrate = (toast: Toast) => (node: HTMLElement) => {
		if (!toast.spark) return;
		const timer = setTimeout(() => spark(node, toast.spark!), 240);
		return () => clearTimeout(timer);
	};
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={['toasts', { held: toasts.held }]} aria-live="polite" onpointerenter={(e) => e.pointerType === 'mouse' && toasts.hold()} onpointerleave={(e) => e.pointerType === 'mouse' && toasts.release()}>
	{#each toasts.items as toast (toast.id)}
		{const [Icon, hue] = $derived(MARKS[toast.mark])}
		{const by = $derived(pushed?.id === toast.id ? pushed.by : 0)}
		<div
			class={['toast', { special: toast.spark, moving: by }]}
			data-hue={hue}
			style:translate={by ? `${by}px` : undefined}
			style:opacity={by ? Math.max(0.15, 1 - Math.abs(by) / 180) : undefined}
			animate:flip={{ duration: 240 }}
			transition:fly={{ y: 22, duration: prefersReducedMotion.current ? 0 : 340, easing: cubicOut }}
			onpointerdown={(e) => {
				if (e.pointerType === 'mouse' || (e.target as Element).closest('button')) return;
				e.currentTarget.setPointerCapture(e.pointerId);
				pushed = { id: toast.id, from: e.clientX, by: 0 };
				toasts.hold();
			}}
			onpointermove={(e) => pushed?.id === toast.id && (pushed.by = e.clientX - pushed.from)}
			onpointerup={drop}
			onpointercancel={drop}
		>
			<i class={{ clock: toast.action }} style:--lasts="{toast.lasts}ms" {@attach celebrate(toast)}><Icon size={15} strokeWidth={2.1} /></i>
			<span>{toast.message}</span>
			{#if toast.action}
				{const action = $derived(toast.action)}
				<button
					type="button"
					onclick={() => {
						action.run();
						toasts.dismiss(toast.id);
					}}>{action.label}</button
				>
			{/if}
		</div>
	{/each}
</div>

<style>
	.toasts {
		position: fixed;
		z-index: 60;
		left: 50%;
		translate: -50%;
		bottom: calc(var(--tabbar-h) + var(--safe-bottom) + var(--dock, 0px) + 1rem);
		display: grid;
		justify-items: center;
		gap: 0.5rem;
		width: max-content;
		max-width: calc(100vw - 2rem);
		pointer-events: none;
	}
	.toast {
		display: flex;
		align-items: center;
		gap: 0.6875rem;
		min-height: 2.875rem;
		padding: 0.4375rem 1.125rem 0.4375rem 0.5rem;
		border: 1px solid color-mix(in srgb, var(--hue) 20%, var(--feed-rule));
		border-radius: 1.4375rem;
		/* Lit from its icon. */
		background: radial-gradient(9rem 5rem at 1.25rem 50%, color-mix(in srgb, var(--hue) 15%, transparent), transparent) var(--card);
		color: var(--ink);
		font-weight: 500;
		font-size: 0.875rem;
		line-height: 1.35;
		box-shadow: var(--shadow);
		pointer-events: auto;
		touch-action: pan-y;
		transition: translate 0.3s var(--ease), opacity 0.3s;
	}
	:global(.dark) .toast {
		background-color: var(--raised);
	}
	.moving {
		transition: none;
		user-select: none;
	}
	.special {
		box-shadow: var(--shadow), 0 0 44px -10px color-mix(in srgb, var(--hue) 60%, transparent);
	}
	[data-hue='danger'] {
		--hue: var(--danger);
		--tint: var(--danger-bg);
	}
	i {
		position: relative;
		flex: none;
		display: grid;
		place-items: center;
		width: 1.875rem;
		height: 1.875rem;
		border-radius: 50%;
		background: var(--tint);
		color: var(--hue);
	}
	/* Round it, how long there still is to change your mind. */
	.clock::after {
		content: '';
		position: absolute;
		inset: -1px;
		border-radius: 50%;
		background: conic-gradient(var(--hue) var(--left), transparent 0);
		mask: radial-gradient(closest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px));
		animation: run-out var(--lasts) linear both;
	}
	.held .clock::after {
		animation-play-state: paused;
	}
	button {
		flex: none;
		margin-right: -0.5rem;
		padding: 0.3125rem 0.75rem;
		border-radius: 99px;
		background: var(--accent);
		color: var(--bg);
		font-weight: 540;
		font-size: 0.8125rem;
		transition: scale 0.2s var(--ease), background-color 0.2s;
	}
	button:hover {
		background: var(--ink-hover);
	}
	button:active {
		scale: 0.94;
	}
	@media (pointer: coarse) {
		button {
			min-height: 2.25rem;
		}
	}
	/* The icon is drawn, as if with a pen. */
	@media (prefers-reduced-motion: no-preference) {
		i {
			animation: pop 0.5s var(--spring) backwards;
		}
		i :global(svg > *) {
			animation: draw 0.75s 0.12s ease-out backwards;
		}
		[data-hue='danger'] i :global(svg) {
			animation: shake 0.5s 0.3s ease-out;
		}
	}
	@keyframes pop {
		from { scale: 0.4; }
	}
	@keyframes draw {
		from { stroke-dasharray: 0 90; }
		to { stroke-dasharray: 90 0; }
	}
	@keyframes shake {
		20% { translate: -2px; rotate: -9deg; }
		45% { translate: 2px; rotate: 8deg; }
		70% { translate: -1px; rotate: -4deg; }
	}
	@keyframes run-out {
		from { --left: 360deg; }
		to { --left: 0deg; }
	}
</style>
