<script lang="ts">
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import Conversation from '$lib/components/Conversation.svelte';
	const id = $derived(page.params.id!);
</script>

{#key `${auth.userId}:${id}`}<Conversation {id} />{/key}
