<script lang="ts">
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { toneOf } from '$lib/tone';
	import Empty from './Empty.svelte';
	let { message, retry }: { message: string; retry: () => void } = $props();
</script>

<Empty title="That did not load" eye={toneOf(message) === 'offline' ? 'dozing' : 'still'} body={message}>
	<button type="button" class="btn" onclick={retry}><RotateCcw size={15} />Try again</button>
</Empty>
