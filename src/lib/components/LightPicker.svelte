<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import { MOODS, hourly, type Lit } from '$lib/light';
	import { swap, unfold } from '$lib/motion';
	import { RAMPS, chance, strip, type LightId, type Ramp } from '$lib/ramps';
	import { light } from '$lib/stores/light.svelte';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { tint } from '$lib/stores/tint.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import Light from './Light.svelte';
	import RampEditor from './RampEditor.svelte';

	/** The light behind the whole app: every page its own, one that is ready made, or one the reader mixes. */
	const NAMES = { own: 'Automatic', mine: 'Yours' } as Record<LightId, string>;
	for (const { id, name } of RAMPS) NAMES[id] = name;
	const LINES = { own: 'Every page has a light of its own, and the feed keeps the hours.', mine: 'Mixed by you, and the same behind every page.' } as Partial<Record<LightId, string>>;

	const shown = $derived<Lit>(tint.mood ? { mood: tint.mood, strength: 1, chosen: true } : { mood: hourly(new Date().getHours()), strength: 1 });
	/** Some of the many there are when each page has its own. */
	const SOME = [MOODS.dusk, MOODS.shelf, MOODS.diary, MOODS.people];

	function choose(id: LightId) {
		// Theirs begins as whatever is on, or as a surprise.
		prefs.set({ light: id, ...(id === 'mine' && !prefs.ramp && { ramp: tint.ramp ?? chance() }) });
		buzz('tick');
		light.swell();
	}
	function mix(ramp: Ramp) {
		const before = prefs.ramp;
		// There is one of their own, so a change to another takes its place.
		if (before && prefs.light !== 'mine') toasts.show('This is now your light', { action: { label: 'Undo', run: () => prefs.set({ light: 'mine', ramp: before }) } });
		prefs.set({ light: 'mine', ramp });
	}
</script>

{#snippet swatch(id: LightId, background?: string)}
	<button type="button" role="radio" aria-checked={prefs.light === id} aria-label={NAMES[id]} title={NAMES[id]} style:background onclick={() => choose(id)}>
		{#if id === 'own'}{#each SOME as mood, i (i)}<i style:background="linear-gradient(to top, {mood.join(', ')})"></i>{/each}
		{:else if !background}<Plus size={17} />{/if}
	</button>
{/snippet}

<div class="picker">
	<div class="view">
		<Light lit={shown} />
		{#key prefs.light}
			<div in:swap={{ duration: 320, y: 8 }}>
				<b>{NAMES[prefs.light]}</b>
				<p>{LINES[prefs.light] ?? 'The same behind every page.'}</p>
			</div>
		{/key}
	</div>
	<div class="swatches" role="radiogroup" aria-label="Light">
		{@render swatch('own')}
		{#each RAMPS as { id, ramp } (id)}{@render swatch(id, strip(ramp, 'to top'))}{/each}
		{@render swatch('mine', prefs.ramp ? strip(prefs.ramp, 'to top') : undefined)}
	</div>
	{#if tint.ramp}
		<div transition:unfold={{ duration: 340 }}><RampEditor ramp={tint.ramp} onchange={mix} /></div>
	{/if}
</div>
{#if tint.ramp}
	<label transition:unfold>
		<span><b>Books and readers keep theirs</b><small>Their pages stay in the colours of the cover or picture</small></span>
		<input type="checkbox" role="switch" checked={prefs.keepOwn} onchange={(e) => (prefs.set({ keepOwn: e.currentTarget.checked }), buzz('tick'))} />
	</label>
{/if}

<style>
	.picker {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
		padding-top: clamp(1rem, 4vw, 1.5rem);
	}
	/* A piece of a page, so that it is seen how it lies there and under words. */
	.view {
		position: relative;
		isolation: isolate;
		display: grid;
		align-items: end;
		height: 9.5rem;
		padding: 1rem 1.125rem;
		border-radius: 1.125rem;
		overflow: hidden;
		background: var(--bg);
	}
	.view > :global(.light) {
		height: 11rem;
	}
	.view > div {
		grid-area: 1 / 1;
	}
	.view b {
		display: block;
		font: 400 1.75rem/1.15 var(--title);
		letter-spacing: -0.022em;
	}
	.view p {
		font: 400 0.875rem/1.4 var(--ui);
		color: var(--muted);
		text-wrap: pretty;
	}
	.swatches {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 2.75rem));
		justify-content: space-between;
		gap: 0.75rem 0.5rem;
	}
	@media (min-width: 640px) {
		.swatches {
			grid-template-columns: repeat(9, minmax(0, 2.75rem));
		}
	}
	button {
		display: flex;
		align-items: center;
		justify-content: center;
		aspect-ratio: 1;
		border-radius: 50%;
		overflow: hidden;
		background: var(--btn);
		color: var(--muted);
		transition: scale 0.3s var(--spring), box-shadow 0.25s;
	}
	button:active {
		scale: 0.9;
	}
	@media (hover: hover) {
		button:hover {
			scale: 1.08;
		}
	}
	button[aria-checked='true'] {
		box-shadow: 0 0 0 2px var(--surf), 0 0 0 4px var(--ink);
	}
	button i {
		flex: 1;
		align-self: stretch;
	}
	label {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		cursor: pointer;
	}
	label b {
		display: block;
		font: 520 0.9375rem/1.35 var(--ui);
		letter-spacing: -0.005em;
	}
	small {
		display: block;
		font: 400 0.8125rem/1.35 var(--ui);
		color: var(--hint);
		text-wrap: pretty;
	}
</style>
