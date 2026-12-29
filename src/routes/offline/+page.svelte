<script lang="ts">
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Library from '@lucide/svelte/icons/library';
	import Newspaper from '@lucide/svelte/icons/newspaper';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Empty from '$lib/components/Empty.svelte';
	import Meta from '$lib/components/Meta.svelte';

	const OPEN = [['/', Newspaper, 'sky', 'Feed'], ['/diary', BookOpen, 'violet', 'Diary'], ['/shelf', Library, 'aqua', 'Shelf'], ['/write', PenLine, 'indigo', 'Write']] as const;
</script>

<Meta title="Offline" description="" noindex />
<!-- Must work without JavaScript, which may not be cached: the form reloads whatever address this stands in for. -->
<Empty eye="dozing" title="You are offline" body="This page has not been opened on this device yet. These still work, and what you do there is kept until you are back online.">
	<nav aria-label="Still here">{#each OPEN as [href, Icon, hue, name] (href)}<a {href} data-hue={hue} data-sveltekit-reload><span class="tile"><Icon size={18} strokeWidth={1.75} /></span>{name}</a>{/each}</nav>
	<form><button class="btn"><RotateCcw size={15} />Try again</button></form>
</Empty>

<style>
	nav {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.5rem;
		width: 100%;
		margin-bottom: 0.75rem;
	}
	a {
		display: grid;
		justify-items: center;
		gap: 0.5rem;
		font: 480 0.875rem var(--ui);
	}
	.tile {
		width: 3rem;
		height: 3rem;
	}
</style>
