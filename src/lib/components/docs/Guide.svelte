<script lang="ts">
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import type { Place, Topic } from '$lib/api/guides';
	import { API_BASE } from '$lib/api/v1';
	import { apiKey } from '$lib/stores/apikey.svelte';
	import Meta from '../Meta.svelte';
	import Topics from './Topics.svelte';

	/** A page of the documentation that explains something. Its examples are about whoever reads it, as far as that is known. */
	let { title, about, description, topics }: { title: string; about: string; description: string; topics: (place: Place) => Topic[] } = $props();
	const all = $derived(topics({ base: page.url.origin + API_BASE, key: apiKey.value || 'trt_your_key', user: auth.username ?? 'ada' }));
</script>

<Meta title="{title} in the API" image="/api/og?of=developers" {description} />

<header>
	<h1>{title}</h1>
	<p>{about}</p>
	<ul>
		{#each all as { id, title } (id)}<li><a href="#{id}">{title}</a></li>{/each}
	</ul>
</header>
<Topics topics={all} />

<style>
	header {
		padding-block: clamp(1.75rem, 5vw, 3rem) 0.75rem;
	}
	h1 {
		font-size: clamp(2.125rem, 1.6rem + 2vw, 3rem);
		font-weight: 380;
		line-height: 1.04;
		letter-spacing: -0.028em;
	}
	p {
		max-width: 36rem;
		padding-top: 0.625rem;
		font: 400 1.0625rem/1.5 var(--text);
		color: var(--muted);
		text-wrap: pretty;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		padding-top: 1.125rem;
	}
	a {
		display: block;
		padding: 0.3125rem 0.75rem;
		border-radius: 99px;
		background: var(--btn);
		font: 480 0.8125rem/1.4 var(--ui);
		transition: background-color 0.2s, scale 0.3s var(--spring);
	}
	a:hover {
		background: var(--btn-over);
	}
	a:active {
		scale: 0.96;
	}
</style>
