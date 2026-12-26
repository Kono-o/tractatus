<script lang="ts">
	import type { Snippet } from 'svelte';

	/** One thought, by its number, which is also its address. */
	let { n, children }: { n: string; children: Snippet } = $props();
</script>

<p id={n}><a href="#{n}" aria-label="Link to {n}">{n}</a><span>{@render children()}</span></p>

<style>
	p {
		display: grid;
		grid-template-columns: var(--margin) minmax(0, 1fr);
		scroll-margin-top: calc(var(--header-h) + 2rem);
		font: 400 1.125rem/1.5 var(--text);
		color: var(--muted);
		text-wrap: pretty;
	}
	/* In a book the number stands on the line of what it counts. */
	p > a {
		font: 400 0.875rem/1.9286 var(--ui);
		font-variant-numeric: tabular-nums;
		color: var(--hint);
		transition: color 0.2s;
	}
	p > a:hover,
	p:target > a {
		color: var(--accent);
	}
	p:target > span {
		color: var(--ink);
	}
	span :global(a) {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--feed-rule);
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
		transition: text-decoration-color 0.2s;
	}
	span :global(a:hover) {
		text-decoration-color: currentColor;
	}
	span :global(:is(code, kbd)) {
		padding: 0.125em 0.375em;
		border-radius: 0.375rem;
		background: var(--btn);
		font: 400 0.8125em/1.4 var(--mono, monospace);
	}
</style>
