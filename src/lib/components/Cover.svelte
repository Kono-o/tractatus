<script lang="ts">
	/** A book cover over a typeset one, which shows while the art loads and stays when there is none. */
	let {
		src,
		title,
		author = null,
		eager = false
	}: { src: string | null; title: string; author?: string | null; eager?: boolean } = $props();

	// Keep the same cloth binding wherever a title appears.
	const bindings = ['#394d46', '#654039', '#34495c', '#624d32', '#51405a', '#3c5054'];
	const cloth = $derived(bindings[Array.from(title).reduce((n, ch) => (31 * n + ch.charCodeAt(0)) >>> 0, 0) % bindings.length]);
	let failed = $state<string | null>(null);

	function check(event: Event) {
		// Open Library answers some missing covers with a 1×1 pixel instead of an error.
		if ((event.currentTarget as HTMLImageElement).naturalWidth < 5) failed = src;
	}
</script>

<span class="cover" style:--cloth={cloth}>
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
	img {
		position: relative;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.plain {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: 16cqi 9cqi 14cqi 13cqi;
		color: #fff2d9;
		background: linear-gradient(90deg, #0003, #fff1 4%, #0002 6%, transparent 9%), var(--cloth);
		text-align: center;
		overflow: hidden;
	}
	b {
		font: 400 max(5px, 11.5cqi) / 1.15 var(--dm);
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 6;
		line-clamp: 6;
		overflow: hidden;
	}
	i {
		font: 400 max(5px, 7cqi) / 1.3 var(--ui);
		color: #ead9bd;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.plain::before {
		content: '';
		position: absolute;
		inset: 7cqi 5cqi 7cqi 9cqi;
		border-block: 1px solid #eed4a388;
	}
	.plain::after {
		content: '';
		order: 1;
		width: 4cqi;
		height: 4cqi;
		background: #eed4a3;
		rotate: 45deg;
		align-self: center;
	}
	i { order: 2; }
	@container (max-width: 60px) {
		i {
			display: none;
		}
	}
	/* Move the jacket, leaving the link and its hit area in place. */
	@media (prefers-reduced-motion: no-preference) {
		:global(a) > .cover {
			transform-origin: 15% 65%;
			transition: transform 260ms var(--ease), box-shadow 260ms var(--ease);
		}
		:global(a:focus-visible) > .cover {
			transform: perspective(700px) translateY(-3px) rotateY(-8deg);
		}
		@media (hover: hover) and (pointer: fine) {
			:global(a:hover) > .cover {
				transform: perspective(700px) translateY(-3px) rotateY(-9deg) rotateX(2deg);
				box-shadow: 2px 2px #b6ab94, 3px 3px #6a6053, 0 10px 16px -7px #0007;
			}
		}
		:global(a:active) > .cover {
			transform: perspective(700px) scale(.97) rotateY(-4deg);
			transition-duration: 90ms;
		}
	}
</style>
