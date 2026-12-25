<script lang="ts" module>
	const KEY = 'tractatus:text';
	const SIZES = ['0.9', '1', '1.12', '1.25', '1.4'];
</script>

<script lang="ts">
	import AArrowDown from '@lucide/svelte/icons/a-arrow-down';
	import AArrowUp from '@lucide/svelte/icons/a-arrow-up';

	/** The size of the text, remembered on this device. */
	let { scale = $bindable() }: { scale: string } = $props();

	$effect(() => {
		try {
			const saved = localStorage.getItem(KEY);
			if (saved && SIZES.includes(saved)) scale = saved;
		} catch {
			/* a nicety */
		}
	});
	const at = $derived(SIZES.indexOf(scale));
	function step(by: number) {
		scale = SIZES[at + by];
		try {
			localStorage.setItem(KEY, scale);
		} catch {
			/* this page only */
		}
	}
</script>

<button type="button" class="iconbtn" aria-label="Smaller text" disabled={at === 0} onclick={() => step(-1)}><AArrowDown size={17} strokeWidth={1.75} /></button>
<button type="button" class="iconbtn" aria-label="Larger text" disabled={at === SIZES.length - 1} onclick={() => step(1)}><AArrowUp size={17} strokeWidth={1.75} /></button>

<style>
	button:disabled {
		opacity: 0.35;
	}
</style>
