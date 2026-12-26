<script lang="ts">
	import type { Snippet } from 'svelte';
	import { auth } from '$lib/api/auth.svelte';
	import AuthForm from './AuthForm.svelte';
	import Marble from './Marble.svelte';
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
		<div class="paper"><Marble seed={title} ratio={4.4} across={18} /></div>
		<h1>{title}</h1>
		<AuthForm {reason} />
	</div>
{/if}

<style>
	.wait {
		padding-top: 2rem;
	}
	.gate {
		width: 100%;
		max-width: calc(26rem + 2 * var(--pad));
		margin-inline: auto;
		padding: clamp(0.75rem, 6vh, 4rem) var(--pad);
		animation: rise-in 0.5s var(--ease) backwards;
	}
	.paper {
		aspect-ratio: 4.4;
		border-radius: 1.25rem;
		overflow: hidden;
	}
	h1 {
		margin-block: 1.125rem 0.25rem;
		font-size: 2rem;
		font-weight: 380;
		letter-spacing: -0.028em;
		line-height: 1.05;
	}
</style>
