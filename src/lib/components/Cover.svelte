<script lang="ts">
	import { cloth, fit } from '$lib/cloth';

	/** A book cover over a typeset one, which shows while the art loads and stays when there is none. */
	let {
		src,
		title,
		author = null,
		eager = false
	}: { src: string | null; title: string; author?: string | null; eager?: boolean } = $props();

	const binding = $derived(cloth(title));
	let failed = $state<string | null>(null);
	let loaded = $state<string | null>(null);

	function check(event: Event) {
		// Open Library answers some missing covers with a 1×1 pixel instead of an error.
		if ((event.currentTarget as HTMLImageElement).naturalWidth < 5) failed = src;
		else loaded = src;
	}
</script>

<span class="cover" style:--paper={binding.paper} style:--print={binding.ink} style:--fit="{(100 * fit(title)).toFixed(1)}cqi">
	<span class="plain" aria-hidden="true">
		<b>{title}</b>
		{#if author}<i>{author}</i>{/if}
	</span>
	{#if src && failed !== src}
		<img
			{src}
			alt=""
			width="200"
			height="300"
			loading={eager ? 'eager' : 'lazy'}
			decoding="async"
			class={{ loaded: loaded === src }}
			onload={check}
			onerror={() => (failed = src)}
		/>
	{/if}
</span>

<style>
	.cover {
		display: block;
		position: relative;
		width: 100%;
		aspect-ratio: 2 / 3;
		border-radius: 4px;
		overflow: hidden;
		background: var(--surf);
		box-shadow:
			0 0 0 1px color-mix(in srgb, var(--ink) 9%, transparent),
			0 3px 10px -4px rgb(0 0 0 / 0.35);
		container-type: inline-size;
	}
	/* Art settles onto the binding instead of snapping in. */
	img {
		position: relative;
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0;
		transition: opacity 0.45s ease-out;
	}
	img.loaded {
		opacity: 1;
	}
	@media (scripting: none) {
		img {
			opacity: 1;
		}
	}
	.plain {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: 11cqi 9cqi 10cqi 15cqi;
		color: var(--print);
		background: linear-gradient(90deg, #0002, #fff3 3%, #0001 6%, transparent 9%), var(--paper);
		text-align: left;
		overflow: hidden;
	}
	b {
		font: 460 max(4px, var(--fit)) / 1.08 var(--title);
		letter-spacing: -0.02em;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 6;
		line-clamp: 6;
		overflow: hidden;
	}
	i {
		font: 500 max(5px, 6.5cqi) / 1.3 var(--ui);
		opacity: 0.8;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	@container (max-width: 60px) {
		i {
			display: none;
		}
	}
	/* A gloss goes across it as it turns to whoever picked it up. */
	.cover::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(105deg, transparent 38%, rgb(255 255 255 / 0.32) 49%, rgb(255 255 255 / 0.08) 56%, transparent 66%) 130% 0 / 260% 100% no-repeat;
		opacity: 0;
		pointer-events: none;
	}
	/* Move the jacket, leaving the link and its hit area in place. */
	@media (prefers-reduced-motion: no-preference) {
		:global(a) > .cover {
			transform-origin: 15% 65%;
			transition: transform 360ms var(--ease), box-shadow 360ms var(--ease);
		}
		:global(a:focus-visible) > .cover {
			transform: perspective(700px) translateY(-3px) rotateY(-8deg);
		}
		:global(a:is(:hover, :active, :focus-visible)) > .cover::after {
			opacity: 1;
			background-position: -30% 0;
			transition: background-position 0.9s var(--ease) 0.05s;
		}
		@media (hover: hover) and (pointer: fine) {
			:global(a:hover) > .cover {
				transform: perspective(700px) translateY(-3px) rotateY(-9deg) rotateX(2deg);
				box-shadow: 2px 2px #d9d4c8, 3px 3px #7d786c, 0 14px 22px -8px #0009;
			}
		}
		:global(a:active) > .cover {
			transform: perspective(700px) scale(.97) rotateY(-4deg);
			transition-duration: 90ms;
		}
	}
</style>
