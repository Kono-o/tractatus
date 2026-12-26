<script lang="ts">
	import MessageSquareWarning from '@lucide/svelte/icons/message-square-warning';
	import Newspaper from '@lucide/svelte/icons/newspaper';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Search from '@lucide/svelte/icons/search';
	import { page } from '$app/state';
	import Empty from '$lib/components/Empty.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import { reportHref } from '$lib/maker';

	const missing = $derived(page.status === 404);
</script>

<Meta title={missing ? 'Not found' : 'Something went wrong'} description="" noindex />
<div class="shell">
	<Empty title={missing ? 'Whereof one cannot speak' : 'Something went wrong'} body={page.error?.message ?? ''} eye={missing ? 'searching' : 'still'}>
		{#if missing}<a class="btn" href="/"><Newspaper size={15} />Back to the feed</a><a class="btn btn--quiet" href="/search"><Search size={15} />Search</a>
		{:else}<button type="button" class="btn" onclick={() => location.reload()}><RotateCcw size={15} />Try again</button><a class="btn btn--quiet" href={reportHref(`${page.status} at ${page.route.id ?? 'an unknown page'}`)} target="_blank" rel="noopener"><MessageSquareWarning size={15} />Report it</a>{/if}
	</Empty>
</div>
