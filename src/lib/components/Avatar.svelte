<script lang="ts">
	import type { AuthorRef } from '$lib/api/schema';
	import { identicon } from '$lib/identicon';

	let { of, size = 24, eager = false }: { of: Partial<AuthorRef>; size?: number; eager?: boolean } = $props();

	let failed = $state<string | null>(null);

	const icon = $derived(identicon(of.avatarSeed || of.userId || 'default'));
</script>

<span class="avatar" style:--s="{size}px">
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
		<svg viewBox="-50 -50 100 100" aria-hidden="true" class={{ inverse: icon.inverse }} fill="currentColor">
			<circle r={icon.center} />
			{#each icon.angles as angle (angle)}
				<path d={icon.path} transform="rotate({angle})" />
				{#if icon.accent}<path d={icon.accent} transform="rotate({angle + icon.halfStep})" />{/if}
			{/each}
		</svg>
	{/if}
</span>

<style>
	.avatar {
		display: block;
		flex: none;
		width: var(--s);
		height: var(--s);
		border-radius: max(4px, calc(var(--s) * 0.18));
		overflow: hidden;
		box-shadow: 0 0 0 1px var(--rule);
		background: var(--surf);
	}
	.avatar:has(svg) { border-radius: 50%; }
	svg {
		color: var(--ink);
		background: var(--surf);
	}
	svg.inverse {
		color: var(--bg);
		background: var(--ink);
	}
	img,
	svg {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
