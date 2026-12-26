<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Download from '@lucide/svelte/icons/download';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Settings from '@lucide/svelte/icons/settings';
	import { onMount } from 'svelte';
	import { prefersReducedMotion, Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import { fly } from 'svelte/transition';
	import { bytes } from '$lib/format';
	import { renderLead } from '$lib/markdown/lead';
	import { swap } from '$lib/motion';
	import { updates } from '$lib/native/updates.svelte';
	import { spark } from '$lib/touch';
	import Eye from './Eye.svelte';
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

	/** How much of it is here, as it is shown: what arrives in lumps is seen to flow in, and out again if it failed. */
	const here = new Tween(0, { easing: cubicOut });
	$effect(() => {
		if (!updates.open) return;
		const share = stage === 'fetching' ? updates.progress : stage === 'offered' || stage === 'failed' ? 0 : 1;
		void here.set(share, { duration: prefersReducedMotion.current ? 0 : stage === 'fetching' ? 450 : 900 });
	});
	/** All of it has arrived, or none of it will. */
	let eye = $state<Waking>();
	let top = $state<HTMLElement>();
	$effect(() => {
		if (!updates.open || (stage !== 'ready' && stage !== 'failed')) return;
		const timer = setTimeout(() => {
			eye?.react(stage === 'ready' ? 'glad' : 'alarmed');
			if (stage === 'ready') spark(top, 'glints');
		}, stage === 'ready' ? 950 : 200);
		return () => clearTimeout(timer);
	});
</script>

{#snippet notes(text: string)}
	<div class="notes">{@html renderLead(text)}</div>
{/snippet}

{#if updates.news && !writing}
	<Sheet title="What’s new in {updates.news.version}" onclose={() => (updates.news = null)}>
		<div class="top" tabindex="-1" data-autofocus><Waking open={1} pieces={1} /></div>
		{@render notes(updates.news.notes)}
		{#snippet footer()}<button type="button" class="btn btn--primary btn--block" onclick={() => (updates.news = null)}>Start reading</button>{/snippet}
	</Sheet>
{:else if found && updates.open && !writing}
	<Sheet {title} onclose={() => updates.hide()}>
		<!-- Opened by nobody's hand, so no button should look chosen. -->
		<div class="top" tabindex="-1" data-autofocus bind:this={top}><Waking bind:this={eye} open={awake} mood={stage === 'fetching' || stage === 'installing' ? 'reading' : 'still'} pieces={here.current} /></div>
		{#key stage}
			<div in:swap={{ duration: 320, y: 10 }}>
				{#if stage === 'offered'}
					{@render notes(found.notes)}
				{:else if stage === 'fetching'}
					<p class="percent"><b>{Math.round(here.current * 100)}</b>%<small>{bytes(found.size * here.current)} of {bytes(found.size)}</small></p>
					<div class="bar" role="progressbar" aria-label="Downloading" aria-valuenow={percent}><i class="flow" style:translate="{here.current * 100 - 100}% 0"></i></div>
					<p class="say">Go on reading if you like. It carries on without you.</p>
				{:else if stage === 'ready'}
					{@render notes(found.notes)}
					<p class="say">{updates.silent && updates.auto ? 'The app closes for a moment. Or leave it, and it goes in by itself while you are away.' : 'The app closes for a moment while Android puts it in.'}</p>
				{:else if stage === 'permission'}
					<!-- What to look for over there. -->
					<div class="allow" aria-hidden="true"><i><Eye open={1} size={22} /></i><span><b>Tractatus</b>Allow from this source</span><em></em></div>
					<p class="say">Android wants your word before an app may update itself. Allow it for Tractatus on the next screen, then come back here. It asks only once.</p>
				{:else if stage === 'installing'}
					<div class="bar" aria-hidden="true"><i class="flow"></i></div>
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
	<button type="button" class={['pill', { ready: stage === 'ready' }]} style:--done={updates.progress} transition:fly={{ y: 24, duration: prefersReducedMotion.current ? 0 : 320 }} onclick={() => (updates.open = true)}>
		<i>{#if stage === 'ready'}<Check size={14} strokeWidth={3} />{/if}</i>{stage === 'ready' ? `Version ${found.version} is ready` : `Fetching ${found.version}, ${percent}%`}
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
	/* One line after another, as they would be read. */
	.notes :global(:is(p, li)) {
		animation: rise-in 0.55s var(--ease) 0.25s backwards;
	}
	.notes :global(li:nth-child(2)) { animation-delay: 0.32s; }
	.notes :global(li:nth-child(3)) { animation-delay: 0.39s; }
	.notes :global(li:nth-child(4)) { animation-delay: 0.46s; }
	.notes :global(li:nth-child(n + 5)) { animation-delay: 0.52s; }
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
		display: flex;
		align-items: baseline;
		margin-top: 1.25rem;
		font: 400 1.5rem/1 var(--title);
		color: var(--hint);
	}
	.percent small {
		margin: 0 0 0 auto;
		font: 400 0.875rem/1 var(--ui);
		font-variant-numeric: tabular-nums;
	}
	.percent b {
		font-weight: 400;
		font-size: 3.25rem;
		letter-spacing: -0.04em;
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}
	/* A line of the light behind the eye. */
	.bar {
		height: 6px;
		margin-top: 1rem;
		overflow: hidden;
		border-radius: 3px;
		background: var(--btn);
	}
	.bar i {
		--from: #7f9cff;
		--to: #f4a27e;
		height: 100%;
	}
	.allow {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-top: 1.25rem;
		padding: 0.75rem 0.875rem;
		border-radius: 1.125rem;
		background: var(--btn);
		box-shadow: var(--rim);
		font: 400 0.8125rem/1.35 var(--ui);
		color: var(--hint);
	}
	.allow i {
		display: grid;
		place-items: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 0.8125rem;
		background: radial-gradient(circle at 50% -10%, #4a5ff0, #6a3fb0 34%, #000 72%);
		color: #fff;
	}
	.allow b {
		display: block;
		font: 540 0.9375rem/1.3 var(--ui);
		color: var(--ink);
	}
	/* A switch, being switched. */
	.allow em {
		position: relative;
		flex: none;
		width: 2.75rem;
		height: 1.625rem;
		margin-left: auto;
		border-radius: 99px;
		background: var(--ok);
		animation: allowed 3.6s 0.6s var(--ease) infinite backwards;
	}
	.allow em::after {
		content: '';
		position: absolute;
		inset: 0.1875rem 0.1875rem auto auto;
		width: 1.25rem;
		height: 1.25rem;
		border-radius: 50%;
		background: var(--bg);
		animation: slid 3.6s 0.6s var(--ease) infinite backwards;
	}
	@keyframes allowed {
		0%, 18% { background: var(--feed-rule); }
		30%, 100% { background: var(--ok); }
	}
	@keyframes slid {
		0%, 18% { translate: -1.125rem 0; scale: 0.9; }
		24% { scale: 1.12 0.96; }
		32%, 100% { translate: 0 0; scale: 1; }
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
	/* And when it is full, there is a tick in it. */
	.ready i {
		display: grid;
		place-items: center;
		background: var(--ok);
		color: var(--bg);
		mask: none;
		animation: done 0.6s var(--spring);
	}
	.ready {
		box-shadow: var(--shadow), 0 0 34px -6px var(--ok);
	}
	@keyframes done {
		from { scale: 0.3; rotate: -40deg; }
	}
</style>
