<script lang="ts">
	import ThemePages from './ThemePages.svelte';
	import { RAMPS } from '$lib/ramps';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { tint } from '$lib/stores/tint.svelte';
	import Light from './Light.svelte';
	import Look from './Look.svelte';
	import ThemeSheet from './ThemeSheet.svelte';

	/** The colours behind the app, moving as they do there, and the way to where they are changed. */
	let open = $state(false);
	const now = $derived([...RAMPS, ...prefs.themes].find(({ id }) => id === prefs.light)?.name ?? 'Automatic');
</script>

<Look id="light" name="Theme" {now} onclick={() => (open = true)}>
	{#if tint.mood}
		<span class="page"><Light lit={{ mood: tint.mood, strength: 1, chosen: true }} /></span>
	{:else}
		<span class="fan"><ThemePages /></span>
	{/if}
</Look>
{#if open}<ThemeSheet onclose={() => (open = false)} />{/if}

<style>
	.fan { scale: 0.8; }
	.page {
		position: absolute;
		inset: 0;
		isolation: isolate;
		overflow: hidden;
		border-radius: inherit;
		background: var(--bg);
	}
	.page :global(.light) {
		height: 135%;
	}
	.page::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ink) 14%, transparent);
	}
</style>
