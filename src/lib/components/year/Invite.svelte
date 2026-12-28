<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { onMount } from 'svelte';
	import { auth } from '$lib/api/auth.svelte';
	import { myYear } from '$lib/api/queries';
	import { unfold } from '$lib/motion';
	import { resource } from '$lib/resource.svelte';
	import { isEmpty, season } from '$lib/year';
	import Play from './Play.svelte';

	/** The year as it ends, at the head of the feed until it is sent away. After that it is in the stats. */
	const KEY = 'tractatus-year';
	const year = season();
	let due = $state(false);
	onMount(() => {
		try {
			due = year !== null && localStorage.getItem(KEY) !== String(year);
		} catch {
			// Without storage it could never be sent away.
		}
	});
	const read = resource(() => (due && auth.userId ? `${auth.userId} ${year}` : null), () => myYear(year), 'year ');
	const y = $derived(read.data);
	function dismiss() {
		due = false;
		localStorage.setItem(KEY, String(year));
	}
</script>

{#if due && y && year !== null && !isEmpty(y)}
	<div class="invite" transition:unfold>
		<Play {year} reader={y.reader} />
		<button type="button" aria-label="Hide this" onclick={dismiss}><X size={16} /></button>
	</div>
{/if}

<style>
	.invite {
		position: relative;
		margin-block: 0.75rem 0.5rem;
	}
	.invite > :global(.play) {
		padding-right: 3.75rem;
	}
	button {
		position: absolute;
		top: 0;
		right: 0;
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		color: #fff;
	}
</style>
