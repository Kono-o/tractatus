<script lang="ts">
	import { untrack } from 'svelte';
	import { furnish } from '$lib/binding';
	import { cloth, fit } from '$lib/cloth';
	import { far, isMissing, likeness, near, recall, remember, retryCover, setMissing } from '$lib/covers';

	/**
	 * A book. One without a picture gets a cloth binding with something stamped on it. It is drawn in
	 * tome.css. `bare` is the front board alone, for where the rest is drawn some other way.
	 */
	let {
		src,
		title,
		author = null,
		eager = false,
		bare = false
	}: { src: string | null; title: string; author?: string | null; eager?: boolean; bare?: boolean } = $props();

	const binding = $derived(cloth(title));
	const extras = $derived(furnish(title));
	/** Our copy of this one could not be had, so it comes from where we get them. */
	let direct = $state.raw<{ of: string; at: string } | null>(null);
	const elsewhere = $derived(direct !== null && direct.of === src ? direct.at : null);
	const address = $derived(src ? (elsewhere ?? near(src)) : null);
	let failed = $state<string | null>(null);
	let retryCount = $state(0);
	let loaded = $state<string | null>(null);
	/** Came before there was anything to soften. */
	let instant = $state<string | null>(null);
	/** The picture is all there, and what was under it can go. */
	let settled = $state<string | null>(null);
	const pictured = $derived.by(() => {
		void retryCount;
		return address !== null && failed !== address && !isMissing(address);
	});
	/** Seen before: it is simply there. */
	const known = $derived(address !== null && recall(address) !== undefined);
	/** Seen in another size, which will do until this one has come. */
	const like = $derived(address !== null && !known ? likeness(address) : null);

	$effect(() => {
		if (!src || pictured) return;
		const original = src;
		const retry = () => {
			retryCover(original);
			direct = null;
			failed = null;
			retryCount++;
		};
		window.addEventListener('online', retry);
		return () => window.removeEventListener('online', retry);
	});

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

<span class={['cover tome', extras.whole, { bare }]} style={extras.style} data-title={title} data-author={author}>
	{#if !bare}{#each extras.under as thing (thing)}<i class={thing}></i>{/each}{/if}
	<span class="board">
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
				{#if author}<em>{author}</em>{/if}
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
		{#each extras.on as thing (thing)}<i class={thing}></i>{/each}
	</span>
</span>

<style>
	/* Art settles onto the binding the first time, instead of snapping in. */
	img {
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
	.like.like {
		position: absolute;
		inset-block: 0;
	}
	@media (scripting: none) {
		img {
			opacity: 1;
		}
	}
</style>
