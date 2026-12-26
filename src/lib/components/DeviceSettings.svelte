<script lang="ts">
	import { onMount } from 'svelte';
	import Download from '@lucide/svelte/icons/download';
	import { isNativeApp, setLauncherIcon } from '$lib/native';
	import { swap } from '$lib/motion';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { buzz } from '$lib/touch';
	import Eye from './Eye.svelte';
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
	const ICONS = [['dark', 'Dark'], ['light', 'Light'], ['match', 'Match the theme']] as const;

	function setIcon(icon: (typeof ICONS)[number][0]) {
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
		<div><h3>App icon</h3><p>{#key prefs.icon}<span in:swap>{prefs.icon === 'match' ? 'Follows the theme' : prefs.icon === 'light' ? 'Light' : 'Dark'}, once you leave the app</span>{/key}</p></div>
		<div class="icons" role="radiogroup" aria-label="App icon">
			{#each ICONS as [icon, label] (icon)}
				<button type="button" class={['icon', icon]} role="radio" aria-checked={prefs.icon === icon} aria-label={label} title={label} onclick={() => setIcon(icon)}><Eye open={icon === 'dark' ? 0 : 1} size={24} /></button>
			{/each}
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
		box-shadow: var(--rim);
	}
	.icons {
		display: flex;
		gap: 0.625rem;
	}
	.icon {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 0.875rem;
		background: #000;
		color: #fff;
		box-shadow: 0 0 0 1px var(--feed-rule);
		transition: scale 0.3s var(--spring), box-shadow 0.25s;
	}
	.icon.light {
		background: #fbfaf7;
		color: #17150f;
	}
	.icon.match {
		background: linear-gradient(135deg, #000 50%, #fbfaf7 50%);
		color: #8d8a92;
	}
	.icon:active {
		scale: 0.92;
	}
	.icon[aria-checked='true'] {
		box-shadow: 0 0 0 2px var(--card), 0 0 0 4px var(--ink);
	}
</style>
