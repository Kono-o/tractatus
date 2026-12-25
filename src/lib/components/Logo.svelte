<script lang="ts">
	import { navigating } from '$app/state';
	import { theme } from '$lib/stores/theme.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Eye from './Eye.svelte';

	let eye: Eye;
	/** A mouse is on it. */
	let near = $state(false);
	/** The next page is taking its time. */
	let waiting = $state(false);
	$effect(() => {
		if (!navigating.to) return;
		const timer = setTimeout(() => (waiting = true), 350);
		return () => {
			clearTimeout(timer);
			waiting = false;
		};
	});
	// Shut, it looks up from under its lid at whoever comes near, and to read what is coming.
	const open = $derived(theme.light ? 1 : waiting ? 0.7 : near ? 0.45 : 0);

	let heard = 0;
	$effect(() => {
		const said = toasts.items.at(-1);
		if (!said || said.id <= heard) return;
		heard = said.id;
		eye.react(said.tone === 'error' ? 'alarmed' : 'glad');
	});
</script>

<div class="logo">
	<button
		type="button"
		onclick={() => {
			near = false;
			theme.toggle();
		}}
		onpointerenter={(e) => (near = e.pointerType === 'mouse')}
		onpointerleave={() => (near = false)}
		aria-label={theme.light ? 'Switch to the dark theme' : 'Switch to the light theme'}
		title={theme.light ? 'Switch to the dark theme' : 'Switch to the light theme'}
	>
		<Eye bind:this={eye} {open} size={25} mood={waiting ? 'reading' : 'still'} lively />
	</button>
	<a href="/">Tractatus</a>
</div>

<style>
	.logo {
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}
	button {
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.625rem;
		margin-left: -0.375rem;
	}
	button :global(svg) {
		transition: scale 0.3s var(--spring);
	}
	button:hover :global(svg) {
		scale: 1.12;
	}
	button:active :global(svg) {
		scale: 0.85;
	}
	a {
		/* A line of type sits above the middle of its box. This puts the capital level with the eye. */
		translate: 0 0.13em;
		font: 440 1.625rem/1 var(--title);
		letter-spacing: -0.035em;
	}
	@media (max-width: 375px) {
		.logo { gap: 0.125rem; }
		a { font-size: 1.375rem; }
	}
</style>
