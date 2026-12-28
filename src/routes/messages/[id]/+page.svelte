<script lang="ts">
	import { page } from '$app/state';
	import Conversation from '$lib/components/Conversation.svelte';
	const id = $derived(page.params.id!);
</script>

{#key id}<Conversation {id} />{/key}
