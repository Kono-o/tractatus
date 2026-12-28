<script lang="ts">
	import type { Snippet } from 'svelte';

	/** One part of a paper, by its number. `wide` is for one with more to show than sentences. */
	let { n, title, wide = false, children }: { n: number; title: string; wide?: boolean; children: Snippet } = $props();
</script>

<section class={{ wide }}>
	<h2 id={String(n)}><a href="#{n}" aria-label="Link to {n}">{n}</a><span>{title}</span></h2>
	<div class="body">{@render children()}</div>
</section>

<style>
	section {
		display: grid;
		gap: 1.125rem;
		margin-top: 3.25rem;
	}
	h2 {
		display: grid;
		grid-template-columns: var(--margin) minmax(0, 1fr);
		align-items: baseline;
		align-self: start;
		scroll-margin-top: calc(var(--header-h) + 2rem);
		font-size: clamp(1.625rem, 1.3rem + 1.2vw, 2.125rem);
		font-weight: 380;
		line-height: 1.1;
		letter-spacing: -0.026em;
		text-wrap: balance;
	}
	h2 a {
		color: var(--hint);
		transition: color 0.2s;
	}
	h2 a:hover,
	h2:target a {
		color: var(--accent);
	}
	.body {
		display: grid;
		gap: 0.875rem;
	}
	@media (min-width: 900px) {
		section {
			margin-top: 4.5rem;
		}
		section:not(.wide) {
			grid-template-columns: 19rem minmax(0, 1fr);
			gap: 3.5rem;
		}
		section:not(.wide) h2 {
			position: sticky;
			top: calc(var(--header-h) + 1.5rem);
		}
	}
</style>
