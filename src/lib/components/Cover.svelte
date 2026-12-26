<script lang="ts">
	import '$lib/stamps.css';
	import { untrack } from 'svelte';
	import { cloth, fit } from '$lib/cloth';
	import { far, isMissing, likeness, near, recall, remember, setMissing } from '$lib/covers';

	/** A book's cover. One without a picture gets a cloth binding with something stamped on it. */
	let {
		src,
		title,
		author = null,
		eager = false
	}: { src: string | null; title: string; author?: string | null; eager?: boolean } = $props();

	const binding = $derived(cloth(title));
	/** Our copy of this one could not be had, so it comes from where we get them. */
	let direct = $state.raw<{ of: string; at: string } | null>(null);
	const elsewhere = $derived(direct !== null && direct.of === src ? direct.at : null);
	const address = $derived(src ? (elsewhere ?? near(src)) : null);
	let failed = $state<string | null>(null);
	let loaded = $state<string | null>(null);
	/** Came before there was anything to soften. */
	let instant = $state<string | null>(null);
	/** The picture is all there, and what was under it can go. */
	let settled = $state<string | null>(null);
	const pictured = $derived(address !== null && failed !== address && !isMissing(address));
	/** Seen before: it is simply there. */
	const known = $derived(address !== null && recall(address) !== undefined);
	/** Seen in another size, which will do until this one has come. */
	const like = $derived(address !== null && !known ? likeness(address) : null);

	function lose() {
		if (!src || !address) return;
		const at = elsewhere ? null : far(address);
		if (at) return void (direct = { of: src, at });
		for (const one of [address, near(src)]) setMissing(one);
		failed = address;
	}
	/** Watches for the picture. It may have come before the page woke up. */
	const hung = (image: HTMLImageElement) => {
		const began = performance.now();
		const take = () => {
			if (!address) return;
			// Open Library answers some missing covers with a 1×1 pixel instead of an error.
			if (image.naturalWidth < 5) return lose();
			remember(address, image);
			if (performance.now() - began < 120) instant = settled = address;
			loaded = address;
		};
		if (image.complete && image.naturalWidth) return untrack(take);
		image.addEventListener('load', take);
		return () => image.removeEventListener('load', take);
	};
</script>

<span class="cover" data-title={title} data-author={author}>
	{#if !pictured || !(known || like || settled === address)}
		<span
			class={['plain', binding.stamp, `stamp-${binding.stamp}`, { waiting: pictured }]}
			aria-hidden="true"
			style:--paper={binding.paper}
			style:--print={binding.ink}
			style:--pale={binding.pale}
			style:--deep={binding.deep}
			style:--fit="{(100 * fit(title)).toFixed(1)}cqi"
		>
			<b data-letter={title.match(/[\p{L}\p{N}]/u)?.[0]}><span>{title}</span></b>
			{#if author}<i>{author}</i>{/if}
		</span>
	{/if}
	{#if pictured}
		{#if like && settled !== address}<img src={like} alt="" class="like" crossorigin="anonymous" decoding="sync" />{/if}
		{#key address}
			<img
				src={address}
				alt=""
				width="200"
				height="300"
				crossorigin={elsewhere ? undefined : 'anonymous'}
				loading={eager || known ? 'eager' : 'lazy'}
				decoding={known ? 'sync' : 'async'}
				class={{ loaded: known || loaded === address, instant: known || instant === address }}
				onerror={lose}
				ontransitionend={() => loaded === address && (settled = address)}
				{@attach hung}
			/>
		{/key}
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
	/* Art settles onto the binding the first time, instead of snapping in. */
	img {
		position: relative;
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0;
		transition: opacity 0.35s ease-out;
	}
	.loaded,
	.like {
		opacity: 1;
	}
	.instant {
		transition: none;
	}
	.like {
		position: absolute;
		inset: 0;
	}
	@media (scripting: none) {
		img {
			opacity: 1;
		}
	}
	/* Woven cloth, lit from above, with the hinge pressed in along the spine. */
	.plain {
		--size: var(--fit);
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: 11cqi 8cqi 8cqi 17cqi;
		color: var(--print);
		background:
			linear-gradient(90deg, rgb(0 0 0 / 0.22), rgb(255 255 255 / 0.2) 3%, rgb(0 0 0 / 0.2) 7%, rgb(255 255 255 / 0.12) 9%, transparent 13%),
			radial-gradient(110% 70% at 30% 0, rgb(255 255 255 / 0.22), transparent),
			linear-gradient(transparent 60%, rgb(0 0 0 / 0.16)),
			repeating-linear-gradient(0deg, rgb(255 255 255 / 0.07) 0 1px, transparent 1px 3px),
			repeating-linear-gradient(90deg, rgb(0 0 0 / 0.06) 0 1px, transparent 1px 3px),
			var(--paper);
		text-align: left;
		overflow: hidden;
	}
	/* What is stamped on it, in the colour of the lettering. */
	.plain::before {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(150deg, var(--print), color-mix(in srgb, var(--print) 62%, var(--paper)) 55%, var(--print));
		mask: var(--stamp) center / 100% 100% no-repeat;
		opacity: 0.8;
	}
	/* A picture is on its way: only the cloth, unless it takes long. */
	.waiting > *,
	.waiting::before {
		animation: late 0.5s 2.4s backwards;
	}
	@keyframes late {
		from { opacity: 0; }
	}
	b,
	i {
		position: relative;
	}
	b {
		font: 480 max(4px, var(--size)) / 1.08 var(--title);
		letter-spacing: -0.02em;
	}
	b span {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		overflow: hidden;
		padding-bottom: 0.1em;
	}
	i {
		font: 500 max(5px, 6cqi) / 1.3 var(--ui);
		opacity: 0.86;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.frame,
	.plate {
		align-items: center;
		text-align: center;
		padding: 21cqi 11cqi 12cqi 22cqi;
	}
	.frame {
		--size: calc(var(--fit) * 0.86);
	}
	.plate {
		--size: calc(var(--fit) * 0.8);
	}
	.plate b {
		width: 100%;
		padding: 7cqi 4cqi 6cqi;
		border-radius: 1cqi;
		color: var(--deep);
		background: color-mix(in srgb, var(--pale) 30%, #fffdf6);
		box-shadow: 0 0 0 0.6cqi color-mix(in srgb, var(--deep) 30%, transparent) inset, 0 1px 2px rgb(0 0 0 / 0.3);
	}
	/* The waves come up to the foot, so the name stays with the title. */
	.waves {
		justify-content: flex-start;
		gap: 3cqi;
	}
	.quarter {
		--size: calc(var(--fit) * 0.88);
		padding-left: 37cqi;
		padding-right: 6cqi;
	}
	.quarter::after {
		content: '';
		position: absolute;
		inset: 0 70% 0 0;
		z-index: -1;
		background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.12) 40%, rgb(0 0 0 / 0.16)), color-mix(in srgb, var(--paper) 55%, var(--deep) 45%);
	}
	.quarter,
	.bands {
		isolation: isolate;
	}
	.bands {
		--size: calc(var(--fit) * 0.92);
		padding-top: 0;
	}
	.bands b {
		display: grid;
		align-content: center;
		margin: 45cqi -8cqi 0 -17cqi;
		height: 59cqi;
		padding: 0 7cqi 0 17cqi;
		color: var(--deep);
		background: linear-gradient(90deg, rgb(0 0 0 / 0.14), transparent 3%, rgb(0 0 0 / 0.12) 7%, transparent 11%), color-mix(in srgb, var(--pale) 34%, #fffdf6);
	}
	/* Too small to read: the ones with a place for it keep a letter, the others their picture. */
	@container (max-width: 56px) {
		i,
		b span {
			display: none;
		}
		.frame b::after,
		.plate b::after,
		.bands b::after {
			content: attr(data-letter);
			font-size: 38cqi;
			line-height: 1;
			text-transform: uppercase;
		}
		.frame b {
			margin-top: 12cqi;
		}
		.bands b {
			justify-content: center;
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
