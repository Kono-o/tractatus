<script lang="ts">
	import PenLine from '@lucide/svelte/icons/pen-line';
	import Empty from '$lib/components/Empty.svelte';
	import { chats } from '$lib/stores/chats.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
</script>

<!-- Only a wide screen shows this: on a phone the list is the page. -->
{#if chats.items.length}
	<div class="none">
		<Empty title="No conversation open" body="Choose one on the left, or start another.">
			<button type="button" class="btn" onclick={() => (dialogs.newChat = true)}><PenLine size={15} />New message</button>
		</Empty>
	</div>
{/if}

<style>
	.none {
		display: grid;
		place-items: center;
		height: 100%;
	}
</style>
