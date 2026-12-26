<script lang="ts">
	import { LANGUAGES, sample, type Endpoint } from '$lib/api/v1';
	import { apiKey } from '$lib/stores/apikey.svelte';
	import { docs } from '$lib/stores/docs.svelte';
	import Snippet from '../Snippet.svelte';

	/** A call written out, in whichever language was chosen last. */
	let { endpoint, url }: { endpoint: Pick<Endpoint, 'method' | 'example' | 'access'>; url: string } = $props();

	const key = $derived(endpoint.access === 'public' ? null : apiKey.value || 'trt_your_key');
	const code = $derived(sample(docs.language, endpoint, url, key));
	/** A key is copied, but not on show. */
	const shown = $derived(apiKey.value ? code.replaceAll(apiKey.value, `trt_…${apiKey.value.slice(-4)}`) : code);
</script>

{#snippet head()}
	<div class="segments" role="group" aria-label="Language of the examples" style:--at={LANGUAGES.indexOf(docs.language)} style:--of={LANGUAGES.length}>
		{#each LANGUAGES as l (l)}<button type="button" aria-pressed={docs.language === l} onclick={() => (docs.language = l)}>{l}</button>{/each}
	</div>
{/snippet}

<Snippet text={code} {shown} tongue={docs.language} label="Copy the request" {head} />

<style>
	.segments {
		margin-left: -0.5rem;
		background: none;
		box-shadow: none;
	}
	.segments > button {
		min-height: 1.875rem;
		padding-inline: 0.75rem;
		font-size: 0.8125rem;
	}
	@media (max-width: 599px) {
		.segments > button {
			padding-inline: 0.5rem;
		}
	}
</style>
