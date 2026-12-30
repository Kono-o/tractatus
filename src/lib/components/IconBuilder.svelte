<script lang="ts">
	import Palette from '@lucide/svelte/icons/palette';
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import SunMoon from '@lucide/svelte/icons/sun-moon';
	import Shuffle from '@lucide/svelte/icons/shuffle';
	import { EVENTS, ORNAMENTS, STYLES, anyLook, coloursOf, customIcon, sameIcon, inkOf, inksOn, nextOn, seen, type Icons, type Look } from '$lib/icons';
	import { luminance, parse } from '$lib/light';
	import { openPicture } from '$lib/api/images';
	import { renderIcon } from '$lib/notification-icon';
	import ColourPicker from './ColourPicker.svelte';
	import { isNativeApp, pinIcon } from '$lib/native';
	import { isStill } from '$lib/paint';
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
	const SCREENS = [['dark', 'Dark mode'], ['light', 'Light mode']] as const;
	/** Which of them it is for: the theme that is on, unless the other was tapped. */
	let screen = $derived<keyof Icons>(theme.light ? 'light' : 'dark');
	const look = $derived(prefs.icons[screen]);
	const other = $derived<keyof Icons>(screen === 'dark' ? 'light' : 'dark');

	function wear(icons: Partial<Icons>) {
		prefs.set({ icons: { ...prefs.icons, ...icons } });
		theme.wear();
		buzz('tick');
	}
	let picker = $state<'foreground' | 'background' | null>(null);
	let upload: HTMLInputElement;
	const EXTRA_INKS = [
		{ name: 'Violet', hex: '#a78bfa', deep: '#5a32cf' },
		{ name: 'Blue', hex: '#60a5fa', deep: '#0f4fd0' },
		{ name: 'Teal', hex: '#2dd4bf', deep: '#0a6f80' },
		{ name: 'Green', hex: '#4ade80', deep: '#0b6a47' },
		{ name: 'Amber', hex: '#fb923c', deep: '#c9620c' },
		{ name: 'Red', hex: '#f87171', deep: '#a81228' },
		{ name: 'Pink', hex: '#f472b6', deep: '#c92f6e' }
	] as const;
	const eyeOptions = $derived.by(() => {
		const packaged = inksOn(look).map(({ id, name }) => ({ key: id, name, hex: inkOf(id, look.colour), ink: id }));
		const deep = look.colour === 'day';
		const extras = EXTRA_INKS
			.filter(({ name }) => !(name === 'Pink' && packaged.some(({ ink }) => ink === 'rose')))
			.slice(0, Math.max(0, 9 - packaged.length))
			.map(({ name, hex, deep: dark }) => ({ key: name.toLowerCase(), name, hex: deep ? dark : hex, ink: undefined }));
		return [...packaged, ...extras];
	});
	const change = (part: Partial<Look>) => wear({ [screen]: seen({ ...look, ...part }) });
	function colour(which: 'foreground' | 'background', hex: string) {
		if (which === 'foreground') return change({ foreground: hex });
		const light = luminance(parse(hex)) > 0.22;
		change({ background: hex, style: 'plain', colour: light ? 'day' : 'night', ink: light ? 'black' : 'white' });
	}
	async function picture(file: File) {
		const target = screen;
		try {
			const bitmap = await openPicture(file);
			try {
				const side = Math.min(bitmap.width, bitmap.height);
				const canvas = document.createElement('canvas');
				canvas.width = canvas.height = 256;
				const ctx = canvas.getContext('2d')!;
				ctx.fillStyle = '#141414';
				ctx.fillRect(0, 0, 256, 256);
				ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
				wear({ [target]: { ...prefs.icons[target], picture: canvas.toDataURL('image/jpeg', 0.92) } });
				picker = null;
			} finally {
				bitmap.close();
			}
		} catch {
			toasts.error('Could not read this picture. Try a JPEG or PNG.');
		}
	}
	async function pin() {
		try {
			await pinIcon(await renderIcon(look));
		} catch {
			toasts.error('This launcher could not add the icon.');
		}
	}
	function both() {
		const before = prefs.icons;
		wear({ [other]: { ...look } });
		toasts.show('Now the same in both modes', { action: { label: 'Undo', run: () => wear(before) } });
	}

	/** What a colour is of that material. Light and plain ones are known by the colour itself. */
	const patch = (style: Look['style'], colour: Look['colour'], hex: string) => (style === 'glow' || style === 'plain' ? hex : `url(/icons/${style}_${colour}.jpg) center / 180%`);
	/** Each material in the colour that is on, or the first it has. */
	const sample = (style: Look['style']) => {
		const all = coloursOf(style);
		const { id, hex } = all.find(({ id }) => id === look.colour) ?? all[0];
		return style === 'plain' ? hex : `url(/icons/${style}_${id}.jpg) center / cover`;
	};

	/** What the holidays look like, one after the other, beginning with the next. */
	const soon = nextOn();
	const HOLIDAYS = EVENTS.map(({ id }) => id);
	let turn = $state(HOLIDAYS.indexOf(EVENTS.find(({ name }) => name === soon.name)!.id));
	$effect(() => {
		if (!prefs.holidays || isStill()) return;
		const timer = setInterval(() => document.hidden || turn++, 1500);
		return () => clearInterval(timer);
	});

	/** How many times it was left to chance, for the dice to turn. */
	let throws = $state(0);
</script>

{#snippet colourRow(which: 'foreground' | 'background', eye: boolean, value: string)}
	<div class="colours">
		<div class="presets" role="radiogroup" aria-label={eye ? 'Colour of the eye' : 'Colour of the background'}>
			{#if eye}
				{#each eyeOptions as option (option.key)}
					<button type="button" class="ringed dot" role="radio"
						aria-checked={option.ink ? !look.foreground && look.ink === option.ink : look.foreground?.toLowerCase() === option.hex.toLowerCase()}
						aria-label={option.name} title={option.name} style:background={option.hex}
						onclick={() => (picker = null, change(option.ink ? { ink: option.ink, foreground: undefined } : { foreground: option.hex }))}></button>
				{/each}
			{:else}
				{#each coloursOf(look.style) as { id, name, hex } (id)}
					<button type="button" class="ringed dot" role="radio" aria-checked={!look.background && look.colour === id}
						aria-label={name} title={name} style:background={patch(look.style, id, hex)}
						onclick={() => (picker = null, change({ colour: id, background: undefined }))}></button>
				{/each}
			{/if}
		</div>
		<button type="button" class="dot ringed mixbtn" aria-label="Custom {which} colour" aria-expanded={picker === which}
			aria-pressed={!!look[which] && !(eye && eyeOptions.some(({ ink, hex }) => !ink && hex.toLowerCase() === look.foreground?.toLowerCase()))}
			onclick={() => (picker = picker === which ? null : which)}><Palette size={16} /></button>
	</div>
	{#if picker === which}
		<ColourPicker hex={value} onchange={(hex) => colour(which, hex)} />
	{/if}
{/snippet}

<Sheet title="App icon" {onclose}>
	<div class="builder">
		<div class="segments screens" style:--at={screen === 'dark' ? 0 : 1} style:--of={2} role="radiogroup" aria-label="Mode of the icon">
			{#each SCREENS as [which, label] (which)}
				<button type="button" class="screen" role="radio" aria-checked={screen === which} onclick={() => ((screen = which), (picker = null), buzz('tick'))}>
					<AppIcon icon={prefs.icons[which]} event={null} size="3.125rem" alive />
					<span class="mode-name">{label}</span>
				</button>
			{/each}
		</div>
		<div class="acts">
			<button type="button" class="btn" onclick={() => (throws++, wear({ [screen]: anyLook() }))}><span class="turning" style:rotate="{throws * 180}deg"><Shuffle size={15} /></span>Shuffle</button>
			<button type="button" class="btn" disabled={sameIcon(prefs.icons.dark, prefs.icons.light)} onclick={both}><SunMoon size={15} />Use for both</button>

			<input hidden type="file" accept="image/png,image/jpeg,image/webp" bind:this={upload} onchange={() => {
				const file = upload.files?.[0];
				upload.value = '';
				if (file) void picture(file);
			}} />

			<button class="btn" type="button" aria-label={look.picture ? 'Change image' : 'Use my own image'} onclick={() => upload.click()}><ImagePlus size={16} />{look.picture ? 'Change' : 'Image'}</button>
		</div>
		{#if look.picture}<button class="btn btn--quiet" type="button" onclick={() => change({ picture: undefined })}>Remove</button>{/if}
		{#if !look.picture}
			<section>
				<div class="line">
					<h3 class="section-title">Eye</h3>
					<div class="segments lids" style:--at={Number(look.open)} style:--of={2} role="radiogroup" aria-label="Eye">
						{#each [[false, 'Shut'], [true, 'Open']] as const as [open, name] (name)}
							<button type="button" class="lid" role="radio" aria-checked={look.open === open} aria-label={name} title={name} onclick={() => change({ open })}><Eye open={open ? 1 : 0} size={23} /></button>
						{/each}
					</div>
				</div>
				<div class="grid five" role="radiogroup" aria-label="Ornament">
					{#each ORNAMENTS as { id, name } (id)}
						<button type="button" class="named" role="radio" aria-checked={look.ornament === id} onclick={() => change({ ornament: id })}><span class="ringed whole"><AppIcon icon={{ ...look, ornament: id }} size="100%" /></span>{name}</button>
					{/each}
				</div>
				{@render colourRow('foreground', true, look.foreground ?? inkOf(look.ink, look.colour))}
			</section>

			<section>
				<h3 class="section-title">Background</h3>
				<div class="grid five" role="radiogroup" aria-label="Background">
					{#each STYLES as { id, name } (id)}
						<button type="button" class="named" role="radio" aria-checked={look.style === id} onclick={() => change({ style: id, background: undefined })}><span class="ringed ground" style:background={sample(id)}></span>{name}</button>
					{/each}
				</div>
				{@render colourRow('background', false, look.background ?? coloursOf(look.style).find(({ id }) => id === look.colour)!.hex)}
			</section>
		{/if}
		{#if customIcon(look) && isNativeApp()}
			<section>
				<button type="button" class="btn" onclick={pin}>Pin this icon to Home</button>
				<small>The shortcut keeps this design. The app drawer uses the built-in version. Notifications follow your mode.</small>
			</section>
		{/if}
		<section>
			<label>
				<AppIcon icon={look} event={prefs.holidays ? HOLIDAYS[turn % HOLIDAYS.length] : null} size="2.875rem" alive />
				<span><b>Dress up for holidays</b><small>{soon.on ? 'Today' : 'Next'} is {soon.name}{soon.on ? '' : `, ${soon.at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}</small></span>
				<input type="checkbox" role="switch" checked={prefs.holidays} onchange={(e) => (prefs.set({ holidays: e.currentTarget.checked }), theme.wear(), buzz('tick'))} />
			</label>
		</section>
		<p class="note">{isNativeApp() ? 'Your home screen changes when you leave the app.' : 'Used for browser notifications. Holidays also decorate the home page.'}</p>
	</div>
</Sheet>

<style>
	.mixbtn.dot { display: grid; place-items: center; background: var(--btn); }
	.mixbtn:not([aria-pressed="true"]) { box-shadow: none; }
	.mixbtn :global(svg) { color: var(--ink); }

	.builder {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
	}
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.75rem;
		border-top: 1px solid;
		border-image: var(--hair);
		padding-top: 0.875rem;
	}
	.section-title { padding: 0; }
	b {
		font: 520 0.9375rem/1.35 var(--ui);
		letter-spacing: -0.005em;
	}
	.ringed {
		transition: scale 0.3s var(--spring), box-shadow 0.25s;
	}
	.ringed[aria-pressed='true'],
	.ringed[aria-checked='true'],
	[aria-checked='true'] > .ringed {
		box-shadow: 0 0 0 2px var(--card), 0 0 0 3.5px var(--ink);
	}
	.dot:active,
	.named:active > .ringed {
		scale: 0.92;
	}
	.screens, .screen { border-radius: 1.125rem; }
	.screens.segments[style*='--at']::before { border-radius: 0.95rem; }
	.screen {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.625rem;
		padding: 0.625rem 0.25rem;
		font-size: 0.8125rem;
	}
	.mode-name { width: 4.5rem; }
	.acts {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
	}
	.acts .btn {
		flex: auto;
		font-size: 0.8125rem;
		padding-inline: 0.375rem;
	}
	@media (max-width: 360px) {
		.screen { flex-direction: column; }
		.acts { gap: 0.25rem; }
		.acts .btn { gap: 0.25rem; font-size: 0.75rem; }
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
	.lid { display: grid; place-items: center; padding-inline: 0.875rem; }
	.dot {
		aspect-ratio: 1;
		width: 100%;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ink) 18%, transparent);
	}
	.grid {
		display: grid;
		gap: 0.75rem;
	}
	.five {
		grid-template-columns: repeat(5, minmax(0, 1fr));
	}
	.colours {
		display: grid;
		grid-template-columns: repeat(10, minmax(0, 2rem));
		gap: 0.5rem;
	}
	.presets { display: contents; }
	.mixbtn[aria-expanded='true'] { background: var(--chosen); }
	.named {
		display: grid;
		justify-items: center;
		align-content: start;
		gap: 0.4375rem;
		font: 450 0.75rem/1.3 var(--ui);
		color: var(--muted);
	}
	.named[aria-checked='true'] {
		color: var(--ink);
	}
	.ground {
		width: 100%;
		aspect-ratio: 1;
		border-radius: 22%;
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
	label > span {
		flex: 1;
		min-width: 0;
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
</style>
