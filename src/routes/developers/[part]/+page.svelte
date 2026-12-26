<script lang="ts">
	import { onMount } from 'svelte';
	import { PARTS } from '$lib/api/docs';
	import { THINGS, one } from '$lib/api/things';
	import { API_BASE } from '$lib/api/v1';
	import Call from '$lib/components/docs/Call.svelte';
	import Fields from '$lib/components/docs/Fields.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import { docs } from '$lib/stores/docs.svelte';
	import { page } from '$app/state';

	let { data } = $props();
	const part = $derived(PARTS[data.part]);
	const things = $derived(Object.entries(THINGS).filter(([, t]) => t.part === part.name));
	onMount(() => void docs.meet());
</script>

<Meta title="{part.name} in the API" image="/api/og?of=developers" description="{part.about} {part.calls.map((c) => c.endpoint.title).join(', ')}." />

<div data-hue={part.hue}>
	<header>
		<h1>{part.name}</h1>
		<p>{part.about}</p>
		<ul>
			{#each part.calls as { id, endpoint } (id)}<li><a href="#{id}">{endpoint.title}</a></li>{/each}
		</ul>
		<p class="base">All of them start with <code>{page.url.origin}{API_BASE}</code></p>
	</header>
	{#each part.calls as { id, endpoint } (id)}<Call {id} {endpoint} answer={data.answers[id]} />{/each}
	{#each things as [id, thing] (id)}
		<section id="a-{id}">
			<h2>What is in {one(thing)}</h2>
			<p>{thing.about}</p>
			<Fields of={thing.fields} />
		</section>
	{/each}
</div>

<style>
	header {
		padding-block: clamp(1.75rem, 5vw, 3rem) 0.5rem;
	}
	h1 {
		font-size: clamp(2.125rem, 1.6rem + 2vw, 3rem);
		font-weight: 380;
		line-height: 1.04;
		letter-spacing: -0.028em;
	}
	header p {
		max-width: 36rem;
		padding-top: 0.625rem;
		font: 400 1.0625rem/1.5 var(--text);
		color: var(--muted);
		text-wrap: pretty;
	}
	header .base {
		padding-top: 1rem;
		font: 400 0.8125rem/1.6 var(--ui);
		color: var(--hint);
	}
	.base code {
		font: 0.8125rem var(--mono);
		color: var(--muted);
		overflow-wrap: anywhere;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		padding-top: 1.125rem;
	}
	li a {
		display: block;
		padding: 0.3125rem 0.75rem;
		border-radius: 99px;
		background: var(--tint);
		font: 480 0.8125rem/1.4 var(--ui);
		color: var(--ink);
		transition: background-color 0.2s, scale 0.3s var(--spring);
	}
	li a:hover {
		background: color-mix(in srgb, var(--hue) 26%, var(--bg));
	}
	li a:active {
		scale: 0.96;
	}
	section {
		max-width: 44rem;
		padding-block: 2.25rem 0.5rem;
		scroll-margin-top: calc(var(--header-h) + var(--safe-top));
	}
	section h2 {
		font-size: 1.5rem;
		font-weight: 400;
		letter-spacing: -0.02em;
	}
	section p {
		padding-block: 0.375rem 0.75rem;
		font-size: 0.9375rem;
		color: var(--muted);
		text-wrap: pretty;
	}
</style>
