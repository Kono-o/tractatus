<script lang="ts">
	import { scrollY } from 'svelte/reactivity/window';
	import Light from './Light.svelte';
	import { gathered } from './nav';

	/**
	 * What stands behind a bar at the top: the same light as behind the page, so there is nothing to
	 * see of it until something passes under. It has no lower edge; what goes under fades away.
	 */
	const there = $derived(gathered(scrollY.current));
</script>

<div class="pane" style:opacity={there}><Light strip off={!there} /></div>

<style>
	.pane {
		position: absolute;
		inset: 0 0 calc(-1.25rem - var(--reach, 0rem));
		z-index: -1;
		pointer-events: none;
	}
</style>
