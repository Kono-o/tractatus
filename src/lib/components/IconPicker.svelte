<script lang="ts">
	import { STYLES, coloursOf } from '$lib/icons';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import AppIcon from './AppIcon.svelte';
	import IconBuilder from './IconBuilder.svelte';
	import Look from './Look.svelte';

	/** What the app looks like on the home screen, and the way to where that is changed. */
	let building = $state(false);
	const now = $derived(theme.look.picture ? 'My image' : theme.look.background || theme.look.foreground ? 'Custom colours' : `${STYLES.find(({ id }) => id === theme.look.style)!.name}, ${coloursOf(theme.look.style).find(({ id }) => id === theme.look.colour)!.name.toLowerCase()}`);
</script>

<Look name="App icon" {now} onclick={() => (building = true)}>
	<AppIcon icon={prefs.icons.dark} event={theme.event} size="2.125rem" /><AppIcon icon={prefs.icons.light} event={theme.event} size="2.125rem" />
</Look>
{#if building}<IconBuilder onclose={() => (building = false)} />{/if}
