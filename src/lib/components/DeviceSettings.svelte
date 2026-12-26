<script lang="ts">
	import { onMount } from 'svelte';
	import Download from '@lucide/svelte/icons/download';
	import { ICONS } from '$lib/icons';
	import { isNativeApp, setLauncherIcon } from '$lib/native';
	import { swap } from '$lib/motion';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { buzz } from '$lib/touch';
	import AppIcon from './AppIcon.svelte';
	import ReadingTools from './ReadingTools.svelte';

	/** What is kept on this phone or computer, and needs no account. */
	let native = $state(false);
	let hand = $state(false);
	onMount(() => {
		native = isNativeApp();
		hand = matchMedia('(pointer: coarse)').matches;
	});

	const THEMES = [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Auto']] as const;
	const MOTIONS = [['lively', 'Lively'], ['calm', 'Calm'], ['still', 'Still']] as const;
	const STARTS = [['/', 'Feed'], ['/books', 'Books'], ['/diary', 'Diary']] as const;
	const iconName = $derived(ICONS.find(({ id }) => id === prefs.icon)?.name ?? 'Follows the theme');

	function setIcon(icon: typeof prefs.icon) {
		prefs.set({ icon });
		buzz('tick');
		void setLauncherIcon(icon === 'match' ? (theme.light ? 'light' : 'dark') : icon);
	}
</script>

{#snippet choice(name: string, options: readonly (readonly [string, string])[], now: string, choose: (value: never) => void)}
	<div class="segments" role="radiogroup" aria-label={name} style:--at={options.findIndex(([value]) => value === now)} style:--of={options.length}>
		{#each options as [value, label] (value)}
			<button type="button" role="radio" aria-checked={now === value} onclick={() => (buzz('tick'), choose(value as never))}>{label}</button>
		{/each}
	</div>
{/snippet}

<div class="row">
	<h3>Theme</h3>
	{@render choice('Theme', THEMES, theme.mode, (mode) => theme.choose(mode))}
</div>
<div class="row">
	<h3>Motion</h3>
	{@render choice('Motion', MOTIONS, prefs.motion, (motion) => prefs.set({ motion }))}
</div>
<div class="row">
	<div><h3>Essay text</h3><p style:font-size="{(0.9375 * Number(prefs.reading)).toFixed(3)}rem" class="sample">Whereof one can speak</p></div>
	<div class="size"><ReadingTools /></div>
</div>
{#if native}
	<div class="row">
		<div><h3>App icon</h3><p>{#key prefs.icon}<span in:swap>{iconName}, once you leave the app</span>{/key}</p></div>
		<div class="icons" role="radiogroup" aria-label="App icon">
			{#each ICONS as { id, name } (id)}
				<button type="button" class="icon" role="radio" aria-checked={prefs.icon === id} aria-label={name} title={name} onclick={() => setIcon(id)}><AppIcon icon={id} size="100%" /></button>
			{/each}
			<!-- Half of each, for the one that changes. -->
			<button type="button" class="icon" role="radio" aria-checked={prefs.icon === 'match'} aria-label="Match the theme" title="Match the theme" onclick={() => setIcon('match')}>
				<AppIcon icon="dark" size="100%" /><span><AppIcon icon="light" size="100%" /></span>
			</button>
		</div>
	</div>
	<div class="row">
		<h3>Open on</h3>
		{@render choice('Open on', STARTS, prefs.start, (start) => prefs.set({ start }))}
	</div>
{:else}
	<div class="row">
		<div><h3>Android app</h3><p>Opens at once and updates itself</p></div>
		<a class="btn" href="/app"><Download size={15} />Get it</a>
	</div>
{/if}
{#if hand}
	<label class="row">
		<span><b>Vibration</b><small>A small knock now and then</small></span>
		<input type="checkbox" role="switch" checked={prefs.buzz} onchange={(e) => (prefs.set({ buzz: e.currentTarget.checked }), buzz('tap'))} />
	</label>
{/if}
<label class="row">
	<span><b>Show spoilers</b><small>In reviews that give things away</small></span>
	<input type="checkbox" role="switch" checked={prefs.spoilers} onchange={(e) => (prefs.set({ spoilers: e.currentTarget.checked }), buzz('tick'))} />
</label>

<style>
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
		flex-wrap: wrap;
	}
	.row > :first-child {
		flex: 1 1 5.5rem;
		min-width: 0;
	}
	h3,
	b {
		display: block;
		font: 520 0.9375rem/1.35 var(--ui);
		letter-spacing: -0.005em;
	}
	p,
	small {
		display: block;
		font: 400 0.8125rem/1.35 var(--ui);
		color: var(--hint);
	}
	p span {
		display: inline-block;
	}
	.sample {
		font-family: var(--text);
		line-height: 1.25;
		transition: font-size 0.25s var(--ease);
	}
	label.row {
		cursor: pointer;
	}
	.segments button {
		min-height: 2.125rem;
		padding-inline: 0.75rem;
		font-size: 0.8125rem;
	}
	.size {
		display: flex;
		border-radius: 99px;
		background: var(--btn);
	}
	.icons {
		flex: 1 0 100%;
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 3.25rem));
		justify-content: space-between;
		gap: 0.75rem 0.625rem;
		padding-block: 0.375rem;
	}
	@media (min-width: 640px) {
		.icons {
			grid-template-columns: repeat(10, minmax(0, 3.25rem));
		}
	}
	.icon {
		position: relative;
		border-radius: 22%;
		transition: scale 0.3s var(--spring), box-shadow 0.25s;
	}
	.icon span {
		position: absolute;
		inset: 0;
		clip-path: polygon(100% 0, 100% 100%, 0 100%);
	}
	.icon:active {
		scale: 0.92;
	}
	.icon[aria-checked='true'] {
		box-shadow: 0 0 0 2px var(--surf), 0 0 0 4px var(--ink);
	}
</style>
