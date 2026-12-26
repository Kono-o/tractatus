<script lang="ts">
	import Download from '@lucide/svelte/icons/download';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Settings from '@lucide/svelte/icons/settings';
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fly } from 'svelte/transition';
	import { bytes } from '$lib/format';
	import { renderLead } from '$lib/markdown/lead';
	import { swap } from '$lib/motion';
	import { updates } from '$lib/native/updates.svelte';
	import Note from './Note.svelte';
	import Sheet from './Sheet.svelte';
	import Waking from './Waking.svelte';

	/** `writing`: someone is in the editor, where nothing may pop up. */
	let { writing }: { writing: boolean } = $props();

	onMount(() => void updates.start());

	const { found, stage } = $derived(updates);
	const percent = $derived(Math.round(updates.progress * 100));
	const title = $derived(
		!found ? ''
		: stage === 'offered' ? `Version ${found.version} is out`
		: stage === 'fetching' ? `Fetching ${found.version}`
		: stage === 'ready' ? `Version ${found.version} is ready`
		: stage === 'permission' ? 'One thing first'
		: stage === 'installing' ? 'Almost there'
		: 'That did not work'
	);
	// Shut while there is nothing, open when it is all here.
	const awake = $derived({ offered: 0, fetching: 0.35 + updates.progress * 0.5, permission: 0.5, ready: 1, installing: 1, failed: 0 }[stage]);
</script>

{#snippet notes(text: string)}
	<div class="notes">{@html renderLead(text)}</div>
{/snippet}

{#if updates.news && !writing}
	<Sheet title="What’s new in {updates.news.version}" onclose={() => (updates.news = null)}>
		<div class="top" tabindex="-1" data-autofocus><Waking open={1} /></div>
		{@render notes(updates.news.notes)}
		{#snippet footer()}<button type="button" class="btn btn--primary btn--block" onclick={() => (updates.news = null)}>Start reading</button>{/snippet}
	</Sheet>
{:else if found && updates.open && !writing}
	<Sheet {title} onclose={() => updates.hide()}>
		<!-- Opened by nobody's hand, so no button should look chosen. -->
		<div class="top" tabindex="-1" data-autofocus><Waking open={awake} mood={stage === 'fetching' || stage === 'installing' ? 'reading' : 'still'} /></div>
		{#key stage}
			<div in:swap={{ duration: 320, y: 10 }}>
				{#if stage === 'offered'}
					{@render notes(found.notes)}
				{:else if stage === 'fetching'}
					<p class="percent"><b>{percent}</b>%</p>
					<div class="bar" role="progressbar" aria-label="Downloading" aria-valuenow={percent}><i style:scale="{updates.progress} 1"></i></div>
					<p class="say">Go on reading if you like. It carries on without you.</p>
				{:else if stage === 'ready'}
					{@render notes(found.notes)}
					<p class="say">{updates.silent && updates.auto ? 'The app closes for a moment. Or leave it, and it goes in by itself while you are away.' : 'The app closes for a moment while Android puts it in.'}</p>
				{:else if stage === 'permission'}
					<p class="say">Android wants your word before an app may update itself. Allow it for Tractatus on the next screen, then come back here. It asks only once.</p>
				{:else if stage === 'installing'}
					<p class="say">The app will close when it is done. Open it again and you have the new one.</p>
				{:else}
					<Note of={updates.error} top="1.25rem" />
				{/if}
			</div>
		{/key}
		{#snippet footer()}
			{#if stage === 'offered'}<small>{bytes(found.size)}</small>{/if}
			{#if stage !== 'installing'}<button type="button" class="btn btn--quiet" onclick={() => updates.hide()}>{stage === 'fetching' ? 'Hide' : 'Later'}</button>{/if}
			{#if stage === 'permission'}
				<button type="button" class="btn btn--primary" onclick={() => updates.allow()}><Settings size={15} />Open settings</button>
			{:else}
				<button type="button" class="btn btn--primary" disabled={stage === 'fetching' || stage === 'installing'} onclick={() => updates.update()}>
					{#if stage === 'failed'}<RotateCcw size={15} />{:else if stage === 'offered' || stage === 'ready'}<Download size={15} />{/if}
					{stage === 'failed' ? 'Try again' : stage === 'fetching' ? 'Fetching…' : stage === 'installing' ? 'Installing…' : 'Update now'}
				</button>
			{/if}
		{/snippet}
	</Sheet>
{:else if found && updates.working && !writing}
	<button type="button" class="pill" style:--done={updates.progress} transition:fly={{ y: 24, duration: prefersReducedMotion.current ? 0 : 320 }} onclick={() => (updates.open = true)}>
		<i></i>{stage === 'ready' ? `Version ${found.version} is ready` : `Fetching ${found.version}, ${percent}%`}
	</button>
{/if}

<style>
	.top {
		outline: none;
	}
	.notes {
		margin-top: 1.25rem;
		color: var(--muted);
		line-height: 1.55;
	}
	.notes :global(p + *),
	.notes :global(li + li) {
		margin-top: 0.625rem;
	}
	.notes :global(li) {
		list-style: none;
	}
	.notes :global(strong) {
		font-weight: 560;
		color: var(--ink);
	}
	.say {
		margin-top: 1.25rem;
		font-size: 0.9375rem;
		color: var(--hint);
		text-wrap: pretty;
	}
	.percent {
		margin-top: 1.25rem;
		font: 400 1.5rem/1 var(--title);
		text-align: center;
		color: var(--hint);
	}
	.percent b {
		font-weight: 400;
		font-size: 3.25rem;
		letter-spacing: -0.04em;
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}
	.bar {
		height: 4px;
		margin-top: 1rem;
		overflow: hidden;
		border-radius: 2px;
		background: var(--surf);
	}
	.bar i {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--ink);
		transform-origin: 0 50%;
		transition: scale 0.3s linear;
	}
	small {
		margin-right: auto;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.pill {
		position: fixed;
		z-index: 30;
		left: 50%;
		translate: -50%;
		bottom: calc(var(--tabbar-h) + var(--safe-bottom) + 1rem);
		display: flex;
		align-items: center;
		gap: 0.625rem;
		min-height: 2.75rem;
		padding: 0 1.125rem 0 0.75rem;
		border: 1px solid var(--feed-rule);
		border-radius: 99px;
		background: var(--raised);
		box-shadow: var(--shadow);
		font: 520 0.875rem var(--ui);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	/* Fills like a dial. */
	.pill i {
		width: 1.25rem;
		height: 1.25rem;
		border-radius: 50%;
		background: conic-gradient(var(--ink) calc(var(--done) * 360deg), var(--feed-rule) 0);
		mask: radial-gradient(closest-side, transparent 62%, #000 66%);
	}
</style>
