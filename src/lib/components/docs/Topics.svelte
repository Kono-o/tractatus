<script lang="ts">
	import type { Topic } from '$lib/api/guides';
	import { apiKey } from '$lib/stores/apikey.svelte';
	import Snippet from '../Snippet.svelte';
	import Rich from './Rich.svelte';

	/** A guide: what there is to say, with the code for it beside it. */
	let { topics }: { topics: Topic[] } = $props();
	/** A key is copied, but not on show. */
	const hide = (text: string) => (apiKey.value ? text.replaceAll(apiKey.value, `trt_…${apiKey.value.slice(-4)}`) : text);
</script>

{#each topics as { id, title, text, code = [], rows, hue } (id)}
	<section {id} data-hue={hue} class={{ plain: !code.length }}>
		<div class="words">
			<h2>{#if hue}<i></i>{/if}<a href="#{id}">{title}</a></h2>
			{#each text as line (line)}<p><Rich text={line} /></p>{/each}
		</div>
		{#if code.length}
			<div class="code">
				{#each code as { name, tongue, text }, i (i)}
					{#snippet head()}<b>{name}</b>{/snippet}
					<Snippet {text} shown={hide(text)} {tongue} label="Copy: {name ?? title}" head={name ? head : undefined} />
				{/each}
			</div>
		{/if}
		{#if rows}
			<dl class={{ coded: rows.coded }}>
				{#each rows.of as [name, about] (name)}<div><dt>{name}</dt><dd>{about}</dd></div>{/each}
			</dl>
		{/if}
	</section>
{/each}

<style>
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.125rem 2.5rem;
		padding-block: 1.75rem;
		scroll-margin-top: calc(var(--header-h) + var(--safe-top));
	}
	.words {
		min-width: 0;
		max-width: 38rem;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		font-size: 1.5rem;
		font-weight: 400;
		letter-spacing: -0.02em;
	}
	i {
		flex: none;
		width: 0.5625rem;
		height: 0.5625rem;
		border-radius: 50%;
		background: var(--hue);
		box-shadow: 0 0 0.875rem color-mix(in srgb, var(--hue) 60%, transparent);
	}
	p {
		padding-top: 0.5rem;
		font-size: 0.9375rem;
		line-height: 1.55;
		color: var(--muted);
		text-wrap: pretty;
	}
	.code {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 0.75rem;
		min-width: 0;
	}
	b {
		overflow: hidden;
		font: 450 0.8125rem/1.4 var(--ui);
		color: var(--hint);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	dl {
		max-width: 44rem;
	}
	dl > div {
		display: grid;
		gap: 0.125rem 1.5rem;
		padding-block: 0.625rem;
		font-size: 0.875rem;
	}
	dl > div + div {
		border-top: 1px solid;
		border-image: var(--hair);
	}
	dt {
		font-weight: 520;
	}
	dd {
		color: var(--muted);
	}
	.coded dt {
		font: 400 0.8125rem/1.6 var(--mono);
	}
	@media (min-width: 600px) {
		dl > div {
			grid-template-columns: minmax(0, 14rem) minmax(0, 1fr);
		}
	}
	@media (min-width: 1240px) {
		section:not(.plain) {
			grid-template-columns: minmax(0, 4fr) minmax(0, 5fr);
			padding-block: 2.25rem;
		}
		dl {
			grid-column: 1 / -1;
		}
	}
</style>
