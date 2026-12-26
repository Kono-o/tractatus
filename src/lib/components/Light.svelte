<script lang="ts">
	import { untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { coverMood, fromCover } from '$lib/covers';
	import { MOODS, type Lit } from '$lib/light';
	import { Sky, pageSky } from '$lib/sky';
	import { theme } from '$lib/stores/theme.svelte';

	/**
	 * A slow light at the edge of whatever it is put in. The `page` has one that stays where it is while
	 * everything else moves, and a bar at the top shows a `strip` of the same.
	 */
	let { lit, from = 'top', busy = false, page = false, strip = false, off = false, night = false, ground }: {
		lit?: Lit; from?: 'top' | 'bottom'; busy?: boolean; page?: boolean; strip?: boolean;
		/** Nothing of it is to be seen just now, so it need not be drawn. */
		off?: boolean;
		/** On something that is black by day as well. */
		night?: boolean;
		/** The colour it fades into, 0 to 1 each, when that is not the page's. */
		ground?: { dark: readonly number[]; light: readonly number[] };
	} = $props();

	let drawn = $state(false);
	/** There was a picture from the start, so there is nothing to fade in. */
	let instant = $state(false);
	let read = $state.raw<{ cover: string; mood: Lit['mood'] } | null>(null);
	const mood = $derived((read && read.cover === lit?.cover ? read.mood : lit?.cover ? coverMood(lit.cover) : null) ?? lit?.mood ?? MOODS.night);
	const sky = untrack(() => (page || strip ? pageSky : new Sky(() => !night && theme.light, ground && (() => (theme.light ? ground!.light : ground!.dark)), night ? undefined : pageSky)));

	$effect(() => {
		const cover = lit?.cover;
		if (!cover) return;
		let wanted = true;
		void fromCover(cover).then((found) => wanted && found && (read = { cover, mood: found }));
		return () => (wanted = false);
	});
	$effect(() => {
		if (strip) return;
		void theme.light;
		sky.turn({ mood, strength: lit?.strength ?? 0, chosen: lit?.chosen });
	});
	$effect(() => {
		if (!strip) sky.busy = busy;
	});

	const pane: Attachment<HTMLElement> = (frame) => {
		const hung = performance.now();
		const first = () => {
			if (!drawn) instant = performance.now() - hung < 90;
			drawn = true;
		};
		return sky.open({ frame, drawn: first, ...(strip ? { fade: 28, off: () => off } : {}) });
	};
	$effect(() => {
		if (strip && !off) sky.show();
	});
</script>

<div class={['light', from, { strip, page, drawn, instant }]} aria-hidden="true" style:--a={mood[1]} style:--b={mood[3]} style:--c={mood[4]} style:--strength={lit?.strength} {@attach pane}></div>

<style>
	.light {
		position: absolute;
		inset: 0 0 auto;
		z-index: -1;
		height: clamp(17rem, 50vh, 30rem);
		overflow: hidden;
		pointer-events: none;
	}
	.page {
		position: fixed;
	}
	.bottom {
		inset: auto 0 0;
		scale: 1 -1;
	}
	.strip {
		inset: 0;
		height: auto;
	}
	/* What stands in until the first picture, and for good where there is no WebGL. The picture hides it, so it may stay. */
	.light:not(.strip)::before {
		content: '';
		position: absolute;
		inset: 0;
		opacity: calc(var(--strength) * 0.4);
		background: radial-gradient(70% 85% at 68% 0, var(--c), color-mix(in srgb, var(--b) 60%, transparent) 25%, color-mix(in srgb, var(--a) 40%, transparent) 60%, transparent);
	}
	/* It came with the page, and is not the one this reader chose. See app.html. */
	:global(.tinted) .page:not(.drawn)::before {
		opacity: 0;
	}
	.strip:not(.drawn) {
		background: linear-gradient(var(--bg) 70%, transparent);
	}
	.light > :global(canvas) {
		position: absolute;
		width: 100%;
		height: 100%;
		opacity: 0;
		transition: opacity 0.6s ease-out;
	}
	.drawn > :global(canvas) {
		opacity: 1;
	}
	.instant > :global(canvas) {
		transition: none;
	}
</style>
