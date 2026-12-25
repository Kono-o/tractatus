<script lang="ts">
	import Empty from './Empty.svelte';
	let { message, retry }: { message: string; retry: () => void } = $props();
</script>

<Empty title="That did not load" eye="still" body={message}>
	<button type="button" class="btn" onclick={retry}>Try again</button>
</Empty>
