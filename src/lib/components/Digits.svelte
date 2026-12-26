<script lang="ts">
	/** A figure worth looking at. Its digits come up into place, and later only the ones that change do. */
	let { of }: { of: number | string } = $props();
	const digits = $derived([...String(of)]);
</script>

<span class="digits">{#each digits as digit, i (`${digits.length - i}/${digit}`)}<span style:--i={i}>{digit}</span>{/each}</span>

<style>
	/* Moved with `top`, which leaves them one word to a screen reader. */
	.digits > span {
		position: relative;
		top: 0;
	}
	@media (prefers-reduced-motion: no-preference) {
		.digits > span {
			animation: up 0.65s var(--ease) backwards;
			animation-delay: calc(var(--i) * 70ms);
		}
	}
	@keyframes up {
		from {
			top: 0.42em;
			opacity: 0;
		}
	}
</style>
