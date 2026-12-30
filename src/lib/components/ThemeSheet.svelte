<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { swap, unfold } from '$lib/motion';
	import { MOST_THEMES, RAMPS, chance, newTheme, type Theme } from '$lib/ramps';
	import { light } from '$lib/stores/light.svelte';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { tint } from '$lib/stores/tint.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import Sheet from './Sheet.svelte';
	import ThemePages from './ThemePages.svelte';
	import ThemeCard from './ThemeCard.svelte';
	import ThemeEditor from './ThemeEditor.svelte';

	/** The colours behind the whole app: every page its own, some that are ready made, and those the reader made. */
	let { onclose }: { onclose: () => void } = $props();

	let editing = $state<string | null>(null);
	const theme = $derived(prefs.themes.find(({ id }) => id === editing));
	const mine = $derived(prefs.themes.find(({ id }) => id === prefs.light));
	const name = $derived(mine?.name ?? RAMPS.find(({ id }) => id === prefs.light)?.name ?? 'Automatic');
	/** The sheet itself is lit by what is chosen. */
	const lit = $derived(tint.mood ? { mood: tint.mood, strength: 0.7, chosen: true } : undefined);

	function choose(id: string) {
		if (id === prefs.light) return;
		prefs.set({ light: id });
		buzz('tick');
		light.swell();
	}
	function make() {
		// It begins as whatever is on, or as a surprise.
		const made = newTheme(prefs.themes, tint.ramp ?? chance());
		if (!made) return;
		prefs.set({ themes: [...prefs.themes, made], light: made.id });
		editing = made.id;
		buzz('tick');
	}
	const change = (id: string, part: Partial<Theme>) => prefs.set({ themes: prefs.themes.map((one) => (one.id === id ? { ...one, ...part } : one)) });
	function drop({ id, name }: Theme) {
		const { themes, light: on } = prefs;
		editing = null;
		prefs.set({ themes: themes.filter((one) => one.id !== id), light: on === id ? 'own' : on });
		toasts.show(`${name} is deleted`, { mark: 'gone', action: { label: 'Undo', run: () => prefs.set({ themes, light: on }) } });
	}
</script>

<Sheet title={theme ? 'Edit theme' : 'Theme'} {onclose} {lit}>
	{#key theme?.id}
		<div class="in" in:swap={{ duration: 260, y: 8 }}>
			{#if theme}
				<div class="top">
					<button type="button" class="btn btn--quiet back" onclick={() => (editing = null)}><ArrowLeft size={16} />All themes</button>
					<button type="button" class="iconbtn" aria-label="Delete theme" title="Delete theme" onclick={() => drop(theme)}><Trash2 size={17} /></button>
				</div>
				<ThemeEditor {theme} onchange={(part) => change(theme.id, part)} />
			{:else}
				<div class="options" role="radiogroup" aria-label="Theme">
					<button class="automatic" type="button" role="radio" aria-label="Automatic" aria-checked={prefs.light === 'own'} onclick={() => choose('own')}>
						<ThemePages />
						<span><b>Automatic</b><small>Colours change with each page</small></span>
						<i aria-hidden="true"></i>
					</button>
					<section>
						<h3 class="section-title">Presets{#if tint.ramp && !mine}<small>{name}</small>{/if}</h3>
						<div class="grid">
							{#each RAMPS as { id, name, ramp }, n (id)}<ThemeCard {name} {ramp} {n} on={prefs.light === id} onclick={() => choose(id)} />{/each}
						</div>
					</section>
					{#if prefs.themes.length}
						<section>
							<h3 class="section-title">My themes</h3>
							{#each prefs.themes as custom (custom.id)}
								<div class="saved">
									<div class="disc"><ThemeCard name={custom.name} ramp={custom.ramp} on={prefs.light === custom.id} onclick={() => choose(custom.id)} /></div>
									<button class="title" type="button" onclick={() => choose(custom.id)}>{custom.name}</button>
									<button type="button" class="iconbtn" aria-label="Edit {custom.name}" onclick={() => (choose(custom.id), editing = custom.id)}><Pencil size={16} /></button>
								</div>
							{/each}
						</section>
					{/if}
				</div>
				{#if prefs.themes.length < MOST_THEMES}<button type="button" class="btn btn--block" onclick={make}><Plus size={16} />New theme</button>{/if}
				{#if tint.ramp}
					<label transition:unfold>
						<span><b>Use cover and profile colours</b><small>On book and reader pages</small></span>
						<input type="checkbox" role="switch" checked={prefs.keepOwn} onchange={(e) => (prefs.set({ keepOwn: e.currentTarget.checked }), buzz('tick'))} />
					</label>
				{/if}
			{/if}
		</div>
	{/key}
</Sheet>

<style>
	.in {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 2.75rem;
	}
	.back {
		margin-left: -0.5rem;
		padding-inline: 0.5rem 0.875rem;
	}
	b,
	small {
		display: block;
	}
	b {
		overflow: hidden;
		font: 520 0.9375rem/1.35 var(--ui);
		letter-spacing: -0.005em;
		text-overflow: ellipsis;
	}
	small {
		font: 400 0.8125rem/1.4 var(--ui);
		color: var(--hint);
		text-wrap: pretty;
	}
	.automatic, .saved {
		display: flex;
		align-items: center;
		width: 100%;
		text-align: left;
		gap: 0.875rem;
	}
	.automatic { padding-block: 0.25rem; }
	.automatic i {
		flex: none;
		margin-left: auto;
		width: 1.125rem;
		height: 1.125rem;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1.5px var(--hint);
	}
	.automatic[aria-checked='true'] i { box-shadow: inset 0 0 0 0.36rem var(--accent); }
	section {
		margin-top: 1rem;
		padding-top: 0.875rem;
		border-top: 1px solid;
		border-image: var(--hair);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(8, minmax(0, 1fr));
		gap: 0.75rem clamp(0.5rem, 2.3vw, 0.875rem);
		padding: 0.25rem;
	}
	.saved { min-height: 2.875rem; padding-left: 0.25rem; }
	.disc { width: 2rem; flex: none; }
	.title {
		flex: 1;
		min-width: 0;
		text-align: left;
		font: 500 0.9375rem var(--ui);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	label {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		cursor: pointer;
	}
</style>
