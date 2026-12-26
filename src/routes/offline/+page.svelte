<script lang="ts">
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Empty from '$lib/components/Empty.svelte';
	import Meta from '$lib/components/Meta.svelte';
</script>

<Meta title="Offline" description="" noindex />
<!-- Must work without JavaScript, which may not be cached: the form reloads whatever address this stands in for. -->
<Empty eye="dozing" title="You are offline" body="Pages you have opened before may still be here. Drafts you are writing are kept on this device.">
	<form><button class="btn"><RotateCcw size={15} />Try again</button></form>
</Empty>
