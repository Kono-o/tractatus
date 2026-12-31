<script lang="ts">
	import type { AuthorRef } from '$lib/api/schema';
	import Marble from './Marble.svelte';

	let { of, size = 24, eager = false }: { of: Partial<AuthorRef>; size?: number; eager?: boolean } = $props();

	let failed = $state<string | null>(null);

	$effect(() => {
		if (!failed || failed !== of.avatarUrl) return;
		const retry = () => { failed = null; };
		window.addEventListener('online', retry);
		return () => window.removeEventListener('online', retry);
	});

	const seed = $derived(of.avatarSeed || of.userId || 'default');
</script>

<span class="avatar" data-seed={seed} style:--s="{size}px">
	{#if of.avatarUrl && failed !== of.avatarUrl}
		{#key of.avatarUrl}
		<img
			src={of.avatarUrl}
			alt=""
			width={size}
			height={size}
			loading={eager ? 'eager' : 'lazy'}
			decoding="async"
			onerror={(e) => {
				if (e.currentTarget.getAttribute('src') === of.avatarUrl) failed = of.avatarUrl;
			}}
		/>
		{/key}
	{:else}
		<Marble {seed} />
	{/if}
</span>

<style>
	.avatar {
		display: block;
		flex: none;
		width: var(--s);
		height: var(--s);
		border-radius: 50%;
		overflow: hidden;
		background: var(--surf);
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
