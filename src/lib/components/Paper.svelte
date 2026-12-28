<script lang="ts">
	import type { Snippet } from 'svelte';
	import Eye from './Eye.svelte';

	/** What has to be said for once and all: privacy, terms. It is laid out like the page about us. */
	let { title, lead, updated, open, children }: { title: string; lead: Snippet; updated: string; /** How far the eye beside the title is open. */ open: number; children: Snippet } = $props();
</script>

<article class="shell">
	<header>
		<div class="eye" aria-hidden="true"><Eye {open} from={open ? 0 : 1} lively={open === 1} size={200} stroke={1.15} /></div>
		<div>
			<h1>{title}</h1>
			<div class="lead">{@render lead()}</div>
			<p class="date">Last changed {updated}</p>
		</div>
	</header>
	{@render children()}
</article>

<style>
	article {
		--margin: 2.75rem;
		max-width: calc(64rem + 2 * var(--pad));
		padding-block: clamp(1rem, 5vh, 3rem) 2rem;
	}
	header {
		display: grid;
		gap: 0.25rem;
	}
	.eye {
		margin: -0.5rem 0 -0.75rem -0.375rem;
	}
	.eye :global(svg) {
		display: block;
		width: 6rem;
		height: 6rem;
	}
	h1 {
		font-size: clamp(2.375rem, 1.5rem + 3.6vw, 4.25rem);
		font-weight: 370;
		line-height: 1.02;
		letter-spacing: -0.034em;
	}
	.lead {
		max-width: 36rem;
		margin-top: 1rem;
		font: 400 1.1875rem/1.5 var(--text);
		color: var(--muted);
		text-wrap: pretty;
	}
	.date {
		margin-top: 0.75rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	@media (min-width: 900px) {
		header {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
			gap: 3rem;
		}
		.eye {
			order: 1;
			margin: 0;
		}
		.eye :global(svg) {
			width: 12.5rem;
			height: 12.5rem;
		}
	}
</style>
