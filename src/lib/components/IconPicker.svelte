<script lang="ts">
	import { backOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { scale } from 'svelte/transition';
	import { ICONS, type IconId, type Icons } from '$lib/icons';
	import { stay } from '$lib/motion';
	import { setLauncherIcon } from '$lib/native';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { buzz } from '$lib/touch';
	import AppIcon from './AppIcon.svelte';

	/** Two home screens, one by night and one by day, and what the app may look like on them. */
	const SCREENS = [['dark', 'Dark theme', 'night'], ['light', 'Light theme', 'day']] as const;

	/** Which of them an icon is chosen for: the one that is on, unless the other was tapped. */
	let screen = $derived<keyof Icons>(theme.light ? 'light' : 'dark');
	const nameOf = (icon: IconId) => ICONS.find(({ id }) => id === icon)!.name;

	function choose(icon: IconId) {
		prefs.set({ icons: { ...prefs.icons, [screen]: icon } });
		buzz('tick');
		void setLauncherIcon(theme.icon);
	}
</script>

<div class="picker">
	<div>
		<h3>App icon</h3>
		<p>One for each theme. Changes when you leave.</p>
	</div>
	<div class="screens" role="radiogroup" aria-label="Theme of the icon">
		{#each SCREENS as [which, label, sky] (which)}
			<button type="button" class="ringed screen {sky}" role="radio" aria-checked={screen === which} aria-label="{label}, {nameOf(prefs.icons[which])}" onclick={() => ((screen = which), buzz('tick'))}>
				<span class="stack">
					{#key prefs.icons[which]}
						<span in:scale={{ start: 0.6, duration: prefersReducedMotion.current ? 0 : 380, easing: backOut }} out:stay={{ duration: 380 }}><AppIcon icon={prefs.icons[which]} size="3.75rem" /></span>
					{/key}
				</span>
				<b>{nameOf(prefs.icons[which])}</b>
				<small>{label}</small>
			</button>
		{/each}
	</div>
	<div class="icons" role="radiogroup" aria-label="Icon for the {screen} theme">
		{#each ICONS as { id, name } (id)}
			<button type="button" class="ringed icon" role="radio" aria-checked={prefs.icons[screen] === id} aria-label={name} title={name} onclick={() => choose(id)}><AppIcon icon={id} size="100%" /></button>
		{/each}
	</div>
</div>

<style>
	.picker {
		display: grid;
		gap: 0.875rem;
	}
	h3 {
		font: 520 0.9375rem/1.35 var(--ui);
		letter-spacing: -0.005em;
	}
	p {
		font: 400 0.8125rem/1.35 var(--ui);
		color: var(--hint);
	}
	.screens {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	.ringed {
		transition: scale 0.3s var(--spring), box-shadow 0.25s;
	}
	.ringed[aria-checked='true'] {
		box-shadow: 0 0 0 2px var(--surf), 0 0 0 4px var(--ink);
	}
	/* Each is as its theme is, whichever is on. */
	.screen {
		display: grid;
		justify-items: center;
		padding: 1rem 0.5rem 0.8125rem;
		border-radius: 1.125rem;
	}
	.screen:active {
		scale: 0.97;
	}
	.night {
		background: #000;
		color: #fff;
	}
	.day {
		background: #fbfaf7;
		color: #17150f;
	}
	.stack {
		--ink: currentColor;
		display: grid;
		margin-bottom: 0.5rem;
	}
	.stack > span {
		grid-area: 1 / 1;
	}
	b {
		font: 520 0.875rem/1.35 var(--ui);
		letter-spacing: -0.005em;
	}
	small {
		font: 400 0.75rem/1.35 var(--ui);
		opacity: 0.66;
	}
	.icons {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 3.25rem));
		justify-content: space-between;
		gap: 0.75rem 0.625rem;
		padding-block: 0.375rem;
	}
	.icon {
		border-radius: 22%;
	}
	.icon:active {
		scale: 0.92;
	}
	@media (min-width: 640px) {
		.picker {
			grid-template-columns: 1fr auto;
			align-items: center;
		}
		.screens {
			grid-template-columns: repeat(2, 10rem);
		}
		.icons {
			grid-column: 1 / -1;
			grid-template-columns: repeat(10, minmax(0, 3.25rem));
		}
	}
</style>
