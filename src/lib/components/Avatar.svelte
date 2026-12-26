<script lang="ts">
	import type { AuthorRef } from '$lib/api/schema';
	import Marble from './Marble.svelte';

	let { of, size = 24, eager = false }: { of: Partial<AuthorRef>; size?: number; eager?: boolean } = $props();

	let failed = $state<string | null>(null);

	const seed = $derived(of.avatarSeed || of.userId || 'default');
</script>

<span class="avatar" data-seed={seed} style:--s="{size}px">
	{#if of.avatarUrl && failed !== of.avatarUrl}
		<img
			src={of.avatarUrl}
			alt=""
			width={size}
			height={size}
			loading={eager ? 'eager' : 'lazy'}
			decoding="async"
			onerror={() => (failed = of.avatarUrl ?? null)}
		/>
	{:else}
		<Marble {seed} across={size < 40 ? 9 : size < 80 ? 12 : 18} />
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
