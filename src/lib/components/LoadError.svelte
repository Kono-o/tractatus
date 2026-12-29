<script lang="ts">
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { toneOf } from '$lib/tone';
	import { net } from '$lib/offline/net.svelte';
	import Empty from './Empty.svelte';
	let { message, retry, away = 'This has not been opened on this device yet. It loads by itself when you are back online.' }: { message: string; retry: () => void; /** What to say without a connection. */ away?: string } = $props();
</script>

<Empty title={net.online ? 'That did not load' : 'You are offline'} eye={!net.online || toneOf(message) === 'offline' ? 'dozing' : 'still'} body={net.online ? message : away}>
	<button type="button" class="btn" onclick={retry}><RotateCcw size={15} />Try again</button>
</Empty>
