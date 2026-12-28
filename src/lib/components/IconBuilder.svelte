<script lang="ts">
	import Copy from '@lucide/svelte/icons/copy';
	import Shuffle from '@lucide/svelte/icons/shuffle';
	import { COLOURS, EVENTS, ORNAMENTS, STYLES, anyLook, iconId, inkOf, inksOn, seen, type Icons, type Look } from '$lib/icons';
	import { unfold } from '$lib/motion';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import AppIcon from './AppIcon.svelte';
	import Eye from './Eye.svelte';
	import Sheet from './Sheet.svelte';

	/** An icon of one's own, put together out of an eye, its colour, what it lies on and what is around it. */
	let { onclose }: { onclose: () => void } = $props();

	/** Two home screens, one by night and one by day, and what the app looks like on them. */
	const SCREENS = [['dark', 'Dark theme', 'night'], ['light', 'Light theme', 'day']] as const;
	/** Which of them it is for: the theme that is on, unless the other was tapped. */
	let screen = $derived<keyof Icons>(theme.light ? 'light' : 'dark');
	const look = $derived(prefs.icons[screen]);
	const other = $derived<keyof Icons>(screen === 'dark' ? 'light' : 'dark');

	function wear(icons: Partial<Icons>) {
		prefs.set({ icons: { ...prefs.icons, ...icons } });
		theme.wear();
		buzz('tick');
	}
	const change = (part: Partial<Look>) => wear({ [screen]: seen({ ...look, ...part }) });
	function both() {
		const before = prefs.icons;
		wear({ [other]: { ...look } });
		toasts.show('Now the same in both themes', { action: { label: 'Undo', run: () => wear(before) } });
	}

	/** How many times it was left to chance, for the dice to turn. */
	let throws = $state(0);
</script>

<Sheet title="App icon" {onclose}>
	<div class="builder">
		<div class="screens" role="radiogroup" aria-label="Theme of the icon">
			{#each SCREENS as [which, label, sky] (which)}
				<button type="button" class="ringed screen {sky}" role="radio" aria-checked={screen === which} onclick={() => ((screen = which), buzz('tick'))}>
					<AppIcon icon={prefs.icons[which]} event={theme.event} size="5rem" alive />
					{label}
				</button>
			{/each}
		</div>
		<div class="acts">
			<button type="button" class="btn" onclick={() => (throws++, wear({ [screen]: anyLook() }))}><span class="turning" style:rotate="{throws * 180}deg"><Shuffle size={15} /></span>Shuffle</button>
			<button type="button" class="btn" disabled={iconId(prefs.icons.dark) === iconId(prefs.icons.light)} onclick={both}><Copy size={15} />Use for both</button>
		</div>

		<section>
			<h3>Eye</h3>
			<div class="line">
				<div class="tiles" role="radiogroup" aria-label="Eye">
					{#each [[false, 'Shut'], [true, 'Open']] as const as [open, name] (name)}
						<button type="button" class="ringed tile lid" role="radio" aria-checked={look.open === open} aria-label={name} title={name} onclick={() => change({ open })}><Eye open={open ? 1 : 0} size={28} /></button>
					{/each}
				</div>
				<div class="tiles inks" role="radiogroup" aria-label="Colour of the eye">
					{#each inksOn(look) as { id, name } (id)}
						<button type="button" class="ringed dot" role="radio" aria-checked={look.ink === id} aria-label={name} title={name} style:background={inkOf(id, look.colour)} onclick={() => change({ ink: id })}></button>
					{/each}
				</div>
			</div>
		</section>

		<section>
			<h3>Background</h3>
			<div class="grid four" role="radiogroup" aria-label="Background">
				{#each STYLES as { id, name } (id)}
					<button type="button" class="named" role="radio" aria-checked={look.style === id} onclick={() => change({ style: id })}>
						<span class="ringed ground" style:background={id === 'plain' ? COLOURS.find((colour) => colour.id === look.colour)!.hex : `url(/icons/${id}_${look.colour}.jpg) center / cover`}></span>{name}
					</button>
				{/each}
			</div>
			<div class="grid eight" role="radiogroup" aria-label="Colour of the background">
				{#each COLOURS as { id, name, hex } (id)}
					<button type="button" class="ringed dot" role="radio" aria-checked={look.colour === id} aria-label={name} title={name} style:background={hex} onclick={() => change({ colour: id })}></button>
				{/each}
			</div>
		</section>

		<section>
			<h3>Ornament</h3>
			<div class="grid five" role="radiogroup" aria-label="Ornament">
				{#each ORNAMENTS as { id, name } (id)}
					<button type="button" class="named" role="radio" aria-checked={look.ornament === id} onclick={() => change({ ornament: id })}><span class="ringed whole"><AppIcon icon={{ ...look, ornament: id }} size="100%" /></span>{name}</button>
				{/each}
			</div>
		</section>

		<section>
			<label>
				<span><b>Dress up for holidays</b><small>For a few days around each, in place of the ornament</small></span>
				<input type="checkbox" role="switch" checked={prefs.holidays} onchange={(e) => (prefs.set({ holidays: e.currentTarget.checked }), theme.wear(), buzz('tick'))} />
			</label>
			{#if prefs.holidays}
				<ul transition:unfold={{ duration: 320 }}>
					{#each EVENTS as { id, name } (id)}<li><AppIcon icon={look} event={id} size="3.25rem" />{name}</li>{/each}
				</ul>
			{/if}
		</section>
		<p class="note">Your home screen changes when you leave the app.</p>
	</div>
</Sheet>

<style>
	.builder {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.375rem;
	}
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.75rem;
	}
	h3,
	b {
		font: 520 0.9375rem/1.35 var(--ui);
		letter-spacing: -0.005em;
	}
	.ringed {
		transition: scale 0.3s var(--spring), box-shadow 0.25s;
	}
	.ringed[aria-checked='true'],
	[aria-checked='true'] > .ringed {
		box-shadow: 0 0 0 2px var(--card), 0 0 0 4px var(--ink);
	}
	.dot:active,
	.tile:active,
	.named:active > .ringed {
		scale: 0.92;
	}
	.screens {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	/* Each is as its theme is, whichever is on. */
	.screen {
		display: grid;
		justify-items: center;
		gap: 0.75rem;
		padding: 1.25rem 0.5rem 0.875rem;
		border-radius: 1.25rem;
		font: 520 0.8125rem/1.35 var(--ui);
	}
	.screen:active {
		scale: 0.98;
	}
	.night {
		--ink: #fff;
		background: #000;
		color: #fff;
	}
	.day {
		--ink: #17150f;
		background: #fbfaf7;
		color: #17150f;
	}
	/* The ring is of the sheet, and not of the screen it goes around. */
	:global(html:not(.dark)) .night[aria-checked='true'] {
		box-shadow: 0 0 0 2px var(--card), 0 0 0 4px #17150f;
	}
	:global(html.dark) .day[aria-checked='true'] {
		box-shadow: 0 0 0 2px var(--card), 0 0 0 4px #fff;
	}
	.acts {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
		margin-top: -0.5rem;
	}
	.turning {
		display: flex;
		transition: rotate 0.5s var(--spring);
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}
	.tiles {
		display: flex;
		align-items: center;
		gap: 0.625rem;
	}
	.tile {
		display: grid;
		place-items: center;
		width: 3.75rem;
		height: 2.75rem;
		border-radius: 0.875rem;
		background: var(--btn);
		color: var(--muted);
	}
	.tile[aria-checked='true'] {
		color: var(--ink);
	}
	.dot {
		aspect-ratio: 1;
		width: 100%;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ink) 18%, transparent);
	}
	.inks .dot {
		width: 2.125rem;
	}
	.grid {
		display: grid;
		gap: 0.75rem;
	}
	.four {
		grid-template-columns: repeat(4, minmax(0, 1fr));
	}
	.five {
		grid-template-columns: repeat(5, minmax(0, 1fr));
	}
	.eight {
		grid-template-columns: repeat(8, minmax(0, 2.25rem));
		justify-content: space-between;
		gap: 0.625rem;
	}
	.named {
		display: grid;
		justify-items: center;
		gap: 0.4375rem;
		font: 450 0.75rem/1.3 var(--ui);
		color: var(--muted);
	}
	.named[aria-checked='true'] {
		color: var(--ink);
	}
	.ground {
		width: 100%;
		height: 3.25rem;
		border-radius: 0.875rem;
		outline: 1px solid color-mix(in srgb, var(--ink) 12%, transparent);
		outline-offset: -1px;
	}
	.whole {
		width: 100%;
		max-width: 4rem;
		border-radius: 22%;
	}
	label {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		cursor: pointer;
	}
	label b,
	small {
		display: block;
	}
	small,
	.note {
		font: 400 0.8125rem/1.35 var(--ui);
		color: var(--hint);
		text-wrap: pretty;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.875rem 0.5rem;
		overflow: hidden;
	}
	li {
		display: grid;
		justify-items: center;
		align-content: start;
		gap: 0.4375rem;
		font: 450 0.75rem/1.3 var(--ui);
		color: var(--muted);
		text-align: center;
	}
</style>
