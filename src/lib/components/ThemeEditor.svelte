<script lang="ts">
	import Dices from '@lucide/svelte/icons/dices';
	import Minus from '@lucide/svelte/icons/minus';
	import { untrack } from 'svelte';
	import { FEWEST, LONGEST_NAME, chance, type Ramp, type Theme } from '$lib/ramps';
	import { light } from '$lib/stores/light.svelte';
	import { buzz } from '$lib/touch';
	import ColourPicker from './ColourPicker.svelte';
	import RampBar from './RampBar.svelte';

	/** A theme of one's own: its name, its colours along a ramp, and the one in hand. The page and the sheet wear it meanwhile. */
	let { theme, onchange }: { theme: Theme; onchange: (part: Partial<Theme>) => void } = $props();

	let at = $state(untrack(() => theme.ramp.length - 1));
	const i = $derived(Math.min(at, theme.ramp.length - 1));
	let bar = $state<RampBar>();
	const paint = (ramp: Ramp) => onchange({ ramp });
	const recolour = (hex: string) => paint(theme.ramp.map((stop, k) => (k === i ? { ...stop, hex } : stop)));
	function surprise() {
		paint(chance());
		buzz('tap');
		light.swell();
	}
</script>

<div class="editor">
	<label class="field"><span>Name</span><input class="input" type="text" aria-label="Name of the theme" maxlength={LONGEST_NAME} autocomplete="off" spellcheck="false" value={theme.name} oninput={(e) => e.currentTarget.value.trim() && onchange({ name: e.currentTarget.value.trim() })} onblur={(e) => (e.currentTarget.value = theme.name)} /></label>
	<RampBar bind:this={bar} ramp={theme.ramp} bind:at={() => i, (n) => (at = n)} onchange={paint} />
	<ColourPicker hex={theme.ramp[i].hex} onchange={recolour} />
	<div class="acts">
		<button type="button" class="btn" disabled={theme.ramp.length <= FEWEST} onclick={() => bar?.drop()}><Minus size={16} />Remove colour</button>
		<button type="button" class="btn" onclick={surprise}><Dices size={16} />Surprise me</button>
	</div>
</div>

<style>
	.editor {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
	}
	.acts {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	.acts .btn {
		padding-inline: 0.5rem;
	}
</style>
