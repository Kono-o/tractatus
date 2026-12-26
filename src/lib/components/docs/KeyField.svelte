<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import { KEY_PREFIX } from '$lib/api/v1';
	import { unfold } from '$lib/motion';
	import { apiKey } from '$lib/stores/apikey.svelte';

	/** Where a key is pasted, for the examples to use. */
	const uid = $props.id();
	const looksRight = $derived(new RegExp(`^${KEY_PREFIX}[0-9a-f]{48}$`).test(apiKey.value));
</script>

<label class="sr-only" for={uid}>Your key</label>
<div>
	<input
		id={uid}
		class="input"
		type="password"
		autocomplete="off"
		autocapitalize="none"
		spellcheck="false"
		placeholder="{KEY_PREFIX}…"
		bind:value={() => apiKey.value, (v) => (apiKey.value = v.trim())}
	/>
	{#if looksRight}<Check size={16} />{/if}
</div>
{#if apiKey.value && !looksRight}<p transition:unfold>A key is {KEY_PREFIX} and 48 letters and numbers. This looks like a part of one.</p>{/if}

<style>
	div {
		position: relative;
	}
	.input {
		padding-right: 2.5rem;
		font-family: var(--mono);
	}
	div :global(svg) {
		position: absolute;
		inset: 0 0.875rem 0 auto;
		margin-block: auto;
		color: var(--ok);
	}
	p {
		padding-top: 0.375rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
</style>
