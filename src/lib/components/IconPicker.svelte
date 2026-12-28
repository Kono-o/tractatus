<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import AppIcon from './AppIcon.svelte';
	import IconBuilder from './IconBuilder.svelte';

	/** What the app looks like on the home screen, and the way to where that is changed. */
	let building = $state(false);
</script>

<button type="button" class="picker" onclick={() => (building = true)}>
	<span><b>App icon</b><small>One for each theme</small></span>
	<span class="now"><AppIcon icon={prefs.icons.dark} event={theme.event} /><AppIcon icon={prefs.icons.light} event={theme.event} /></span>
	<ChevronRight size={17} />
</button>
{#if building}<IconBuilder onclose={() => (building = false)} />{/if}

<style>
	.picker {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		text-align: left;
	}
	.picker > :first-child {
		flex: 1;
		min-width: 0;
	}
	.picker > :global(svg) {
		flex: none;
		margin-right: -0.25rem;
		color: var(--hint);
	}
	.now {
		display: flex;
		gap: 0.5rem;
		transition: scale 0.35s var(--spring);
	}
	.picker:active .now {
		scale: 0.95;
	}
	b,
	small {
		display: block;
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
