<script lang="ts">
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import RecoveryCode from './RecoveryCode.svelte';
	import Sheet from './Sheet.svelte';

	let code = $state('');
	const close = () => (dialogs.recovery = false);
</script>

<Sheet title="Recovery code" onclose={close}>
	<RecoveryCode bind:code />
	{#snippet footer()}
		{#if code}<button type="button" class="btn btn--primary" onclick={close}>I have saved it</button>
		{:else}<button type="button" class="btn btn--quiet" onclick={close}>Not now</button>{/if}
	{/snippet}
</Sheet>
