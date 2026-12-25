<script lang="ts">
	import { page } from '$app/state';
	import Empty from '$lib/components/Empty.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import { reportHref } from '$lib/maker';

	const missing = $derived(page.status === 404);
</script>

<Meta title={missing ? 'Not found' : 'Something went wrong'} description="" noindex />
<div class="shell">
	<Empty title={missing ? 'Whereof one cannot speak' : 'Something went wrong'} body={page.error?.message ?? ''} eye={missing ? 'searching' : 'still'}>
		{#if missing}<a class="btn" href="/">Back to the feed</a><a class="btn btn--quiet" href="/search">Search</a>
		{:else}<button type="button" class="btn" onclick={() => location.reload()}>Try again</button><a class="btn btn--quiet" href={reportHref(`${page.status} at ${page.route.id ?? 'an unknown page'}`)} target="_blank" rel="noopener">Report it</a>{/if}
	</Empty>
</div>
