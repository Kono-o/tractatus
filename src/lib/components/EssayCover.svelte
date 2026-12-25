<script lang="ts">
	import type { EssayCover } from '$lib/api/schema';
	import { smallCopy, srcset } from '$lib/pictures';

	/** The picture an essay goes by. It fills the box it is put in; whoever puts it there gives the shape. */
	let { cover, sizes, eager = false }: { cover: EssayCover; /** How wide it will be, as in the HTML attribute. */ sizes: string; eager?: boolean } = $props();
	let missing = $state<string | null>(null);
	let arrived = $state<string | null>(null);
</script>

<span class="essay-cover" style:background={cover.colors ? `linear-gradient(120deg, ${cover.colors[2]}, ${cover.colors[3]})` : undefined}>
	{#if missing !== cover.url}
		<img
			src={smallCopy(cover.url) ?? cover.url}
			srcset={srcset(cover.url)}
			{sizes}
			alt=""
			style:object-position="{cover.x}% {cover.y}%"
			loading={eager ? 'eager' : 'lazy'}
			fetchpriority={eager ? 'high' : undefined}
			decoding="async"
			referrerpolicy="no-referrer"
			class={{ arrived: arrived === cover.url }}
			onload={() => (arrived = cover.url)}
			onerror={() => (missing = cover.url)}
		/>
	{/if}
</span>

<style>
	.essay-cover {
		display: block;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: inherit;
		background: var(--surf);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: scale 0.9s var(--ease);
	}
	/* Only what a script saw arrive fades in. Without one it is simply there. */
	.arrived {
		animation: fade-in 0.5s var(--ease);
	}
</style>
