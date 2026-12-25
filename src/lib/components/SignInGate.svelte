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
	<div class="gate">
		<h1>{title}</h1>
		<AuthForm {reason} />
	</div>
{/if}

<style>
	.wait {
		padding-top: 2rem;
	}
	.gate {
		display: grid;
		gap: 0.5rem;
		width: 100%;
		max-width: 24rem;
		margin-inline: auto;
		padding: clamp(2rem, 9vh, 6rem) var(--pad);
	}
	h1 {
		font-size: 1.75rem;
	}
</style>
