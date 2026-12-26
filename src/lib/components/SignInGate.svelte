<script lang="ts">
	import type { Snippet } from 'svelte';
	import { auth } from '$lib/api/auth.svelte';
	import AuthForm from './AuthForm.svelte';
	import Skeleton from './Skeleton.svelte';

	/** Pages that belong to someone. Shows a form in place rather than redirecting away and back. */
	let { title, reason, children }: { title: string; reason: string; children: Snippet } = $props();
</script>

{#if !auth.ready}
	<div class="shell wait"><Skeleton rows={4} /></div>
{:else if auth.signedIn}
	{@render children()}
{:else}
	<div class="gate"><AuthForm {title} {reason} /></div>
{/if}

<style>
	.wait {
		padding-top: 2rem;
	}
	.gate {
		width: 100%;
		max-width: calc(26rem + 2 * var(--pad));
		margin-inline: auto;
		padding: 0.75rem var(--pad) 2rem;
	}
	@media (min-width: 860px) {
		.gate {
			max-width: calc(66rem + 2 * var(--pad));
			padding-top: clamp(1rem, 5vh, 3.5rem);
		}
	}
</style>
