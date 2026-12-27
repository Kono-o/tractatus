<script lang="ts">
	/** A heading that is said rather than shown: a word at a time, once, as it appears. */
	let { text, delay = 0 }: { text: string; delay?: number } = $props();
</script>

{#each text.split(' ') as word, i (i)}{#if i}{' '}{/if}<span style:--i={i} style:--after="{delay}ms">{word}</span>{/each}

<style>
	span {
		display: inline-block;
		max-width: 100%;
	}
	@media (prefers-reduced-motion: no-preference) {
		span {
			transform-origin: 0 100%;
			animation: said 0.75s calc(var(--after) + var(--i) * 65ms) var(--ease) backwards;
		}
	}
	@keyframes said {
		from {
			opacity: 0;
			transform: translateY(0.55em) rotate(4deg);
		}
	}
</style>
