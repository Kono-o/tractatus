<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import X from '@lucide/svelte/icons/x';
	import { dialogs } from '$lib/stores/dialogs.svelte';

	/**
	 * A native modal dialog: the browser supplies the focus trap, Escape, the inert page behind and
	 * focus return. A centred card on wide screens, a bottom sheet on narrow ones.
	 */
	let {
		title,
		onclose,
		wide = false,
		children,
		footer
	}: { title: string; onclose: () => void; wide?: boolean; children: Snippet; footer?: Snippet } = $props();

	let pressedOnBackdrop = false;
	/** How far the sheet has been pulled down on a phone. */
	let pulled = $state(0);
	let pull: { y: number; at: number } | null = null;

	function endPull(event: PointerEvent) {
		if (!pull) return;
		const speed = pulled / Math.max(1, event.timeStamp - pull.at);
		pull = null;
		const away = event.type === 'pointerup' && (pulled > 120 || (pulled > 24 && speed > 0.5));
		// It springs back either way: whoever owns the sheet may ask before letting it go.
		pulled = 0;
		if (away) onclose();
	}

	function mount(dialog: HTMLDialogElement) {
		// Moving focus runs other components' blur handlers right here; what they read is not ours to track.
		untrack(() => {
			dialog.showModal();
			dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
		});
		const { overflow } = document.documentElement.style;
		document.documentElement.style.overflow = 'hidden';
		const unregister = dialogs.register(() => onclose());
		return () => {
			unregister();
			document.documentElement.style.overflow = overflow;
			dialog.close();
		};
	}
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
	{@attach mount}
	class={{ wide }}
	aria-label={title}
	oncancel={(e) => {
		// The parent owns whether this is open. Without this, a refused close would desync.
		if (e.target !== e.currentTarget) return;
		e.preventDefault();
		onclose();
	}}
	onpointerdown={(e) => (pressedOnBackdrop = e.target === e.currentTarget)}
	onclick={(e) => {
		// Selecting text and releasing outside is not a request to close.
		if (pressedOnBackdrop && e.target === e.currentTarget) onclose();
	}}
>
	<div class={["panel", { held: pulled > 0 }]} style:translate={pulled ? `0 ${pulled}px` : undefined}>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<header
			onpointerdown={(e) => {
				if (e.pointerType === 'mouse' || innerWidth >= 640 || (e.target as HTMLElement).closest('button')) return;
				pull = { y: e.clientY, at: e.timeStamp };
				e.currentTarget.setPointerCapture(e.pointerId);
			}}
			onpointermove={(e) => pull && (pulled = Math.max(0, e.clientY - pull.y))}
			onpointerup={endPull}
			onpointercancel={endPull}
		>
			<h2>{title}</h2>
			<button type="button" class="iconbtn" aria-label="Close" onclick={onclose}><X size={18} /></button>
		</header>
		<div class="body">{@render children()}</div>
		{#if footer}<footer>{@render footer()}</footer>{/if}
	</div>
</dialog>

<style>
	dialog {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		background: none;
		color: var(--ink);
		overflow: hidden;
	}
	dialog[open] {
		display: grid;
		align-items: end;
		justify-items: center;
	}
	dialog::backdrop {
		background: var(--veil);
		animation: fade 0.2s;
	}
	.panel {
		display: flex;
		flex-direction: column;
		width: 100%;
		min-width: 0;
		max-height: calc(100dvh - var(--safe-top) - 2rem);
		background: var(--bg);
		border-top: 1px solid var(--rule);
		border-radius: 14px 14px 0 0;
		box-shadow: var(--shadow);
		animation: rise 0.32s var(--ease);
		transition: translate 0.25s var(--ease);
	}
	.held {
		transition: none;
	}
	header {
		position: relative;
		touch-action: none;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.75rem 0.75rem 0.5rem 1.25rem;
	}
	h2 {
		font-size: 1.375rem;
	}
	header::before {
		content: '';
		position: absolute;
		top: 0.4375rem;
		left: calc(50% - 1.125rem);
		width: 2.25rem;
		height: 0.25rem;
		border-radius: 2px;
		background: var(--feed-rule);
	}
	header {
		padding-top: 1.125rem;
	}
	.body {
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 0.5rem 1.25rem 1.25rem;
	}
	.body:last-child {
		padding-bottom: calc(1.25rem + var(--safe-bottom));
	}
	footer {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.5rem;
		padding: 0.75rem 1.25rem calc(0.75rem + var(--safe-bottom));
		border-top: 1px solid var(--rule);
	}
	@media (max-width: 639px) {
		.body, footer { padding-inline: var(--pad); }
		header { padding-left: var(--pad); }
	}
	@media (min-width: 640px) {
		header {
			padding-top: 0.75rem;
			touch-action: auto;
		}
		header::before {
			display: none;
		}
		dialog[open] {
			align-items: center;
			padding: 2rem;
		}
		.panel {
			max-width: 25rem;
			max-height: calc(100dvh - 4rem);
			border: 1px solid var(--rule);
			border-radius: 12px;
			animation-name: pop;
		}
		.wide .panel {
			max-width: 38rem;
		}
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	@keyframes rise {
		from {
			transform: translateY(100%);
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(10px) scale(0.98);
		}
	}
</style>
