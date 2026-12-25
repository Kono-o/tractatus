<script lang="ts">
	import { theme } from '$lib/stores/theme.svelte';
</script>

<div class="logo">
	<button
		type="button"
		onclick={() => theme.toggle()}
		aria-label={theme.light ? 'Switch to the dark theme' : 'Switch to the light theme'}
		title={theme.light ? 'Switch to the dark theme' : 'Switch to the light theme'}
	>
		<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			{#if theme.light}
				<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
				<circle cx="12" cy="12" r="3" />
			{:else}
				<path d="m15 18-.722-3.25" /><path d="M2 8a10.645 10.645 0 0 0 20 0" /><path d="m20 15-1.726-2.05" /><path d="m4 15 1.726-2.05" /><path d="m9 18 .722-3.25" />
			{/if}
		</svg>
	</button>
	<a href="/">Tractatus</a>
</div>

<style>
	.logo {
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}
	button {
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.625rem;
		margin-left: -0.375rem;
		transform: translateY(1px);
	}
	button svg {
		transition: scale 0.3s var(--spring);
	}
	button:hover svg {
		scale: 1.12;
	}
	button:active svg {
		scale: 0.85;
	}
	a {
		font: 440 1.625rem/1 var(--title);
		letter-spacing: -0.035em;
	}
	@media (max-width: 375px) {
		.logo { gap: 0.125rem; }
		a { font-size: 1.375rem; }
	}
</style>
