<script lang="ts">
	import { onMount } from 'svelte';
	import Download from '@lucide/svelte/icons/download';
	import Settings from '@lucide/svelte/icons/settings-2';
	import Link from '@lucide/svelte/icons/link';
	import { isNativeApp, linksHere, linkSettings } from '$lib/native';
	import { auth } from '$lib/api/auth.svelte';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { push } from '$lib/stores/push.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { buzz } from '$lib/touch';
	import IconPicker from './IconPicker.svelte';
	import ReadingTools from './ReadingTools.svelte';
	import ThemePicker from './ThemePicker.svelte';

	/** What is kept on this phone or computer, and needs no account: how the app looks, or how it behaves. */
	let { of }: { of: 'looks' | 'habits' } = $props();

	let native = $state(false);
	let hand = $state(false);
	/** Links to Tractatus open in the browser, though they could open here. */
	let astray = $state(false);
	const look = () => {
		void linksHere().then((here) => (astray = !here));
		void push.look();
	};
	onMount(() => {
		native = isNativeApp();
		look();
		hand = matchMedia('(pointer: coarse)').matches;
	});

	const MODES = [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Auto']] as const;
	const MOTIONS = [['lively', 'Lively'], ['calm', 'Calm'], ['still', 'Still']] as const;
	const STARTS = [['/', 'Feed'], ['/books', 'Books'], ['/diary', 'Diary']] as const;
</script>

<!-- Whoever comes back from the phone's settings may have changed it there. -->
<svelte:document onvisibilitychange={() => document.hidden || look()} />

{#snippet choice(name: string, options: readonly (readonly [string, string])[], now: string, choose: (value: never) => void)}
	<div class="segments" role="radiogroup" aria-label={name} style:--at={options.findIndex(([value]) => value === now)} style:--of={options.length}>
		{#each options as [value, label] (value)}
			<button type="button" role="radio" aria-checked={now === value} onclick={() => (buzz('tick'), choose(value as never))}>{label}</button>
		{/each}
	</div>
{/snippet}

{#if of === 'looks'}
	<div class="row">
		<h3>Mode</h3>
		{@render choice('Mode', MODES, theme.mode, (mode) => theme.choose(mode))}
	</div>
	<ThemePicker /><IconPicker />
	<div class="row">
		<div><h3>Essay text</h3><p style:font-size="{(0.9375 * Number(prefs.reading)).toFixed(3)}rem" class="sample">Whereof one can speak</p></div>
		<div class="size"><ReadingTools /></div>
	</div>
	<div class="row">
		<h3>Motion</h3>
		{@render choice('Motion', MOTIONS, prefs.motion, (motion) => prefs.set({ motion }))}
	</div>
{:else}
	{#if auth.signedIn && push.leave === 'denied'}
		<div class="row">
			<div><h3>Notifications</h3><p>{native ? 'Turned off in your phone’s settings' : 'Blocked in your browser’s settings for this site'}</p></div>
			{#if native}<button type="button" class="btn" onclick={push.settings}><Settings size={15} />Allow them</button>{/if}
		</div>
	{:else if auth.signedIn && push.leave === 'never'}
		<div class="row"><div><h3>Notifications</h3><p>{native ? 'They need Google Play services, which this phone does not have' : 'This browser cannot show them'}</p></div></div>
	{:else if auth.signedIn && push.leave}
		<label class="row">
			<span><b>Notifications</b><small>Messages, comments and follows, also while Tractatus is closed</small></span>
			<input type="checkbox" role="switch" checked={push.on} disabled={push.busy} onchange={async (e) => {
				const box = e.currentTarget;
				buzz('tick');
				await (box.checked ? push.turnOn() : push.turnOff());
				box.checked = push.on;
			}} />
		</label>
	{/if}
	{#if native}
		<div class="row">
			<h3>Open on</h3>
			{@render choice('Open on', STARTS, prefs.start, (start) => prefs.set({ start }))}
		</div>
		{#if astray}
			<div class="row">
				<div><h3>Links to Tractatus</h3><p>They open in your browser now</p></div>
				<button type="button" class="btn" onclick={linkSettings}><Link size={15} />Open them here</button>
			</div>
		{/if}
	{:else}
		<div class="row">
			<div><h3>Android app</h3><p>Opens at once and updates itself</p></div>
			<a class="btn" href="/app"><Download size={15} />Get it</a>
		</div>
	{/if}
	<label class="row">
		<span><b>Show spoilers</b><small>In reviews that give things away</small></span>
		<input type="checkbox" role="switch" checked={prefs.spoilers} onchange={(e) => (prefs.set({ spoilers: e.currentTarget.checked }), buzz('tick'))} />
	</label>
	{#if hand}
		<label class="row">
			<span><b>Vibration</b><small>A small knock now and then</small></span>
			<input type="checkbox" role="switch" checked={prefs.buzz} onchange={(e) => (prefs.set({ buzz: e.currentTarget.checked }), buzz('tap'))} />
		</label>
	{/if}
{/if}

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
	@media (max-width: 380px) {
		.row > h3:first-child { flex-basis: auto; }
		.segments button { padding-inline: 0.625rem; }
	}
	.size {
		display: flex;
		border-radius: 99px;
		background: var(--btn);
	}
</style>
