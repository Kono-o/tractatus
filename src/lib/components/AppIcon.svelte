<script lang="ts">
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade, scale } from 'svelte/transition';
	import { STROKE } from '$lib/eye';
	import { COLOURS, artOf, eyeAt, eyePaths, groundOf, type EventId, type Look, type Shape } from '$lib/icons';
	import { stay } from '$lib/motion';
	import { theme } from '$lib/stores/theme.svelte';
	import Eye from './Eye.svelte';

	/** The app as it is on a home screen, so that it is known again there: the one chosen for this theme, or else `icon`. */
	let {
		icon,
		event,
		size = '2.75rem',
		alive = false
	}: {
		icon?: Look;
		/** Dressed for that. Left out, the reader's own is dressed for today, and any other for nothing. */
		event?: EventId | null;
		size?: string;
		/** While it is being put together: whatever changes is seen changing. */
		alive?: boolean;
	} = $props();
	const look = $derived(icon ?? theme.look);
	const day = $derived(event === undefined ? (icon ? null : theme.event) : event);
	const art = $derived(artOf(look, day));
	const place = $derived(eyeAt());
	const ground = $derived(!day && look.background ? look.background : look.style === 'plain' && !day ? COLOURS.find(({ id }) => id === look.colour)!.hex : `url(/icons/${groundOf(look, day)}.jpg) center / cover`);
	const quick = (ms: number) => (prefersReducedMotion.current ? 0 : ms);
</script>

{#snippet drawn(shapes: Shape[])}{#each shapes as { d, line, width, fill }, i (i)}<path {d} fill={fill ?? 'none'} stroke={line} stroke-width={width} stroke-linecap="round" stroke-linejoin="round" />{/each}{/snippet}

<span class="icon" style:width={size} aria-hidden="true">
	{#if !day && look.picture}
		<img class="layer" src={look.picture} alt="" />
	{:else if alive}
		{#key ground}<span class="layer" style:background={ground} in:fade={{ duration: quick(360) }} out:stay={{ duration: 360 }}></span>{/key}
		{#key `${day ?? look.ornament} ${art.ink}`}
			<svg class="layer" viewBox="0 0 100 100" in:scale={{ start: 0.7, duration: quick(420), easing: cubicOut }} out:fade={{ duration: quick(140) }}>{@render drawn(art.under)}</svg>
			<svg class="layer over" viewBox="0 0 100 100" in:scale={{ start: 0.7, duration: quick(420), easing: cubicOut }} out:fade={{ duration: quick(140) }}>{@render drawn(art.over)}</svg>
		{/key}
		<span class="eye" style:color={art.ink} style:left="{place.x}%" style:top="{place.y}%" style:width="{24 * place.scale}%"><Eye open={look.open ? 1 : 0} /></span>
	{:else}
		<span class="layer" style:background={ground}></span>
		<svg class="layer" viewBox="0 0 100 100">
			{@render drawn(art.under)}
			<g transform="translate({place.x} {place.y}) scale({place.scale})">{@render drawn(eyePaths(look.open).map((d) => ({ d, line: art.ink, width: STROKE })))}</g>
			{@render drawn(art.over)}
		</svg>
	{/if}
</span>

<style>
	.icon {
		position: relative;
		isolation: isolate;
		display: block;
		flex: none;
		aspect-ratio: 1;
		border-radius: 22%;
		overflow: hidden;
		user-select: none;
	}
	/* Or black on black, and paper on paper, would have no edge. */
	.icon::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 3;
		border-radius: inherit;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ink) 12%, transparent);
	}
	.layer {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.over {
		z-index: 2;
	}
	.eye {
		position: absolute;
		z-index: 1;
		aspect-ratio: 1;
		transition: color 0.3s, top 0.42s var(--ease);
	}
	.eye :global(svg) {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
