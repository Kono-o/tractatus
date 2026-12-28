<script lang="ts">
	import { goto } from '$app/navigation';
	import { profileHref, sharedYearHref } from '$lib/links';
	import { stamp } from '$lib/format';
	import { sayingOf } from '$lib/year';
	import Meta from '$lib/components/Meta.svelte';
	import Story from '$lib/components/year/Story.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const y = $derived(data.view.value.year);
	const { username } = $derived(y.reader);
	const what = $derived(sayingOf(y, 'open', false).lead);
</script>

<Meta title="@{username}’s {y.year}" description="{what}." image="/api/og{sharedYearHref(username, y.year!)}?v={stamp(y)}" />

<h1 class="sr-only">{what}</h1>
{#key `${username} ${y.year}`}<Story {y} own={false} onclose={() => goto(profileHref(username))} />{/key}
