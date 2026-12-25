<script lang="ts">
	import { page } from '$app/state';
	import Empty from '$lib/components/Empty.svelte';
	import Meta from '$lib/components/Meta.svelte';

	const missing = $derived(page.status === 404);
</script>

<Meta title={missing ? 'Not found' : 'Something went wrong'} description="" noindex />
<div class="shell">
	<Empty title={missing ? 'Whereof one cannot speak' : 'Something went wrong'} body={page.error?.message ?? ''}>
		{#if missing}<a class="btn" href="/">Back to the feed</a><a class="btn btn--quiet" href="/search">Search</a>
		{:else}<button type="button" class="btn" onclick={() => location.reload()}>Try again</button>{/if}
	</Empty>
</div>
