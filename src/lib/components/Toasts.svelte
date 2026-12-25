<script lang="ts">
	import { flip } from 'svelte/animate';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fly } from 'svelte/transition';
	import { toasts } from '$lib/stores/toasts.svelte';
</script>

<div class="toasts" aria-live="polite">
	{#each toasts.items as toast (toast.id)}
		<div class={['toast', { error: toast.tone === 'error' }]} animate:flip={{ duration: 240 }} transition:fly={{ y: 16, duration: prefersReducedMotion.current ? 0 : 280 }}>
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
		bottom: calc(var(--tabbar-h) + var(--safe-bottom) + 1rem);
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
		gap: 0.75rem;
		min-height: 2.75rem;
		padding: 0.5rem 1.125rem;
		border: 1px solid var(--feed-rule);
		border-radius: 99px;
		background: var(--raised);
		color: var(--ink);
		font-weight: 500;
		font-size: 0.875rem;
		box-shadow: var(--shadow);
		pointer-events: auto;
	}
	.toast::before {
		content: '';
		flex: none;
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 50%;
		background: var(--sage);
	}
	.error::before {
		background: var(--danger);
	}
	button {
		margin-right: -0.5rem;
		padding: 0.3125rem 0.75rem;
		border-radius: 99px;
		background: var(--accent);
		color: var(--bg);
		font-weight: 540;
		font-size: 0.8125rem;
	}
</style>
