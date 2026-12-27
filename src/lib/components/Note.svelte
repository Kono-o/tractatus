<script lang="ts">
	import type { Snippet } from 'svelte';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Hourglass from '@lucide/svelte/icons/hourglass';
	import Info from '@lucide/svelte/icons/info';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import { unfold } from '$lib/motion';
	import { toneOf, type Tone } from '$lib/tone';
	import { buzz } from '$lib/touch';

	/**
	 * Something the page has to say: a failure, a warning, a word of advice. Shows itself while there
	 * is a message. Without a `tone` it is a failure, and which kind is worked out from the words.
	 * `slim` is one quiet line under a field.
	 */
	let {
		of,
		tone,
		slim = false,
		top,
		children
	}: { of?: string | null | false; tone?: Tone; slim?: boolean; top?: string; children?: Snippet } = $props();

	const ICONS = { error: CircleAlert, warn: TriangleAlert, offline: WifiOff, wait: Hourglass, info: Info, ok: CircleCheck };
	const kind = $derived(tone ?? toneOf(of || ''));
	const Icon = $derived(ICONS[kind]);
	const urgent = $derived(kind === 'error' || kind === 'offline' || kind === 'wait');
	$effect(() => {
		if (of && urgent) buzz('wrong');
	});
	/** What was wrong with a form must not be below the edge of it. Elsewhere the page stays where it is. */
	const seen = (event: Event & { currentTarget: HTMLElement }) => {
		if (urgent && event.currentTarget.closest('form')) event.currentTarget.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	};
</script>

{#if of}
	<div class={['note', kind, { slim }]} role={urgent ? 'alert' : 'status'} style:margin-top={top} transition:unfold onintroend={seen}>
		{#key of}<span class="glyph"><Icon size={slim ? 14 : 17} strokeWidth={2} /></span>{/key}
		<p>{of}{#if children}{' '}{@render children()}{/if}</p>
	</div>
{/if}

<style>
	.note {
		scroll-margin-block: 1.5rem;
		--hue: var(--danger);
		--tint: var(--danger-bg);
		display: flex;
		align-items: start;
		gap: 0.625rem;
		padding: 0.75rem 0.9375rem 0.75rem 0.8125rem;
		border-radius: var(--radius);
		background: var(--tint);
		font-size: 0.875rem;
		line-height: 1.45;
		text-align: left;
		color: var(--ink);
	}
	.warn { --hue: var(--apricot); --tint: var(--apricot-tint); }
	.wait { --hue: var(--butter); --tint: var(--butter-tint); }
	.offline { --hue: var(--sky); --tint: var(--sky-tint); }
	.info { --hue: var(--lilac); --tint: var(--lilac-tint); }
	.ok { --hue: var(--sage); --tint: var(--sage-tint); }
	.error { color: var(--danger); }
	p {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.glyph {
		flex: none;
		display: grid;
		place-items: center;
		height: 1.45em;
		color: var(--hue);
	}
	.slim {
		gap: 0.375rem;
		margin-top: 0.4375rem;
		padding: 0;
		background: none;
		font-size: 0.8125rem;
		line-height: inherit;
	}
	@media (prefers-reduced-motion: no-preference) {
		.glyph { animation: arrive 0.5s var(--spring) backwards; }
		.error .glyph { animation: shake 0.5s 0.08s ease-out; }
		.wait .glyph :global(svg) { animation: turn-over 3.2s var(--ease) 0.3s infinite; }
		.offline .glyph { animation: fade 1.5s ease-in-out 2; }
	}
	@keyframes arrive {
		from { scale: 0.3; rotate: -30deg; }
	}
	@keyframes shake {
		20% { translate: -3px; rotate: -10deg; }
		45% { translate: 3px; rotate: 8deg; }
		70% { translate: -1.5px; rotate: -4deg; }
	}
	@keyframes turn-over {
		0%, 55% { rotate: 0deg; }
		75%, 100% { rotate: 180deg; }
	}
	@keyframes fade {
		50% { opacity: 0.3; }
	}
</style>
