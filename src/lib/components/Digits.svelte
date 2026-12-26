<script lang="ts">
	import { rise } from '$lib/motion';

	/** A figure worth looking at. When it changes, the digits that are new come up into place. */
	let { of }: { of: number | string } = $props();
	const digits = $derived([...String(of)]);
</script>

<!-- Moved with `top`, which leaves them one word to a screen reader. -->
<span class="digits">{#each digits as digit, i (`${digits.length - i}/${digit}`)}<span in:rise={{ delay: i * 70 }}>{digit}</span>{/each}</span>

<style>
	.digits > span {
		position: relative;
		top: 0;
	}
</style>
