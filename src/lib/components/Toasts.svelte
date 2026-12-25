<script lang="ts">
	import { flip } from 'svelte/animate';
	import { fly } from 'svelte/transition';
	import { toasts } from '$lib/stores/toasts.svelte';
</script>

<div class="toasts" aria-live="polite">
	{#each toasts.items as toast (toast.id)}
		<div class={['toast', { error: toast.tone === 'error' }]} animate:flip={{ duration: 180 }} transition:fly={{ y: 12, duration: 200 }}>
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
		gap: 1rem;
		padding: 0.625rem 1rem;
		border-radius: 8px;
		background: var(--ink);
		color: var(--bg);
		font-weight: 500;
		font-size: 0.8125rem;
		box-shadow: var(--shadow);
		pointer-events: auto;
	}
	.error {
		background: var(--danger-bg);
		color: var(--danger);
	}
	button {
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
</style>
