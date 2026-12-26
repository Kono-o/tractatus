<script lang="ts">
	import Search from '@lucide/svelte/icons/search';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { fold } from '$lib/api/books';
	import { GUIDES, PARTS } from '$lib/api/docs';
	import { unfold } from '$lib/motion';

	/** The contents of the documentation, and a way to find a call by any word of it. `at` is the one being read. */
	let { at = null, onleave = () => {} }: { at?: string | null; onleave?: () => void } = $props();

	let wanted = $state('');
	const words = $derived(fold(wanted).split(' ').filter(Boolean));
	const found = $derived(
		words.length
			? PARTS.flatMap((part) => part.calls.map(({ id, endpoint: e }) => ({ id, e, href: `${part.href}#${id}`, text: fold(`${part.name} ${e.title} ${e.method} ${e.path} ${e.about ?? ''}`) })))
					.filter(({ text }) => words.every((w) => text.includes(w)))
					// What is called that comes before what only mentions it.
					.sort((a, b) => Number(fold(b.e.title).includes(words[0])) - Number(fold(a.e.title).includes(words[0])))
					.slice(0, 12)
			: []
	);
	const path = $derived(page.url.pathname);
	const uid = $props.id();

	function go(event: SubmitEvent) {
		event.preventDefault();
		if (found[0]) (onleave(), (wanted = ''), void goto(found[0].href));
	}
</script>

<nav aria-label="Documentation">
	<form role="search" onsubmit={go}>
		<Search size={15} />
		<label class="sr-only" for={uid}>Find a call</label>
		<input id={uid} class="input" type="search" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Find a call" bind:value={wanted} />
	</form>
	{#if words.length}
		<ul class="found" aria-label="Calls found">
			{#each found as { id, e, href } (id)}
				<li><a {href} onclick={() => (onleave(), (wanted = ''))}><span>{e.title}</span><code>{e.method} {e.path}</code></a></li>
			{:else}
				<li class="none">Nothing goes by that name.</li>
			{/each}
		</ul>
	{:else}
		<h2>Guides</h2>
		<ul>
			{#each GUIDES as { href, name } (href)}<li><a {href} aria-current={path === href ? 'page' : undefined} onclick={onleave}>{name}</a></li>{/each}
		</ul>
		<h2>Every call</h2>
		<ul>
			{#each PARTS as part (part.href)}
				{const here = $derived(path === part.href)}
				<li data-hue={part.hue}>
					<a href={part.href} aria-current={here ? 'page' : undefined} onclick={onleave}><i></i>{part.name}</a>
					{#if here}
						<ul class="calls" transition:unfold>
							{#each part.calls as { id, endpoint } (id)}<li><a href="#{id}" class={{ at: at === id }} aria-current={at === id ? 'true' : undefined} onclick={onleave}>{endpoint.title}</a></li>{/each}
						</ul>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</nav>

<style>
	form {
		position: relative;
		margin-bottom: 1.25rem;
	}
	input::-webkit-search-cancel-button {
		display: none;
	}
	form :global(svg) {
		position: absolute;
		inset: 0 auto 0 0.875rem;
		z-index: 1;
		margin-block: auto;
		color: var(--hint);
		pointer-events: none;
	}
	.input {
		min-height: 2.5rem;
		padding: 0.375rem 0.875rem 0.375rem 2.375rem;
		border-radius: 99px;
		font-size: 0.875rem;
	}
	h2 {
		padding: 0 0.75rem 0.375rem;
		font: 450 0.8125rem/1.4 var(--ui);
		letter-spacing: 0;
		color: var(--hint);
	}
	ul + h2 {
		padding-top: 1.25rem;
	}
	a {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.375rem 0.75rem;
		border-radius: 0.75rem;
		font: 480 0.9375rem/1.4 var(--ui);
		color: var(--muted);
		transition: background-color 0.2s, color 0.2s;
	}
	a:hover {
		color: var(--ink);
	}
	[aria-current='page'] {
		background: var(--btn);
		color: var(--ink);
	}
	i {
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 50%;
		background: var(--hue);
		opacity: 0.55;
		transition: opacity 0.3s, scale 0.4s var(--spring), box-shadow 0.4s;
	}
	[aria-current='page'] i {
		opacity: 1;
		scale: 1.15;
		box-shadow: 0 0 0.75rem color-mix(in srgb, var(--hue) 70%, transparent);
	}
	.calls {
		padding: 0.25rem 0 0.5rem 1.0625rem;
	}
	.calls a {
		position: relative;
		padding-block: 0.25rem;
		font-size: 0.8125rem;
		font-weight: 450;
		color: var(--hint);
	}
	.calls a:hover,
	.calls .at {
		color: var(--ink);
	}
	/* A small light beside the one that is being read. */
	.calls a::before {
		content: '';
		position: absolute;
		left: 0;
		width: 0.25rem;
		height: 0.25rem;
		border-radius: 50%;
		background: var(--hue);
		opacity: 0;
		scale: 0;
		transition: opacity 0.25s, scale 0.35s var(--spring);
	}
	.calls .at::before {
		opacity: 1;
		scale: 1;
	}
	.found a {
		display: grid;
		gap: 0;
		padding-block: 0.5rem;
		color: var(--ink);
		font-size: 0.875rem;
	}
	.found a:hover,
	.found li:first-child a {
		background: var(--btn);
	}
	.found code {
		font: 0.6875rem/1.5 var(--mono);
		color: var(--hint);
		overflow-wrap: anywhere;
	}
	.none {
		padding: 0.375rem 0.75rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	@media (pointer: coarse) {
		a {
			padding-block: 0.5625rem;
		}
		.calls a {
			padding-block: 0.4375rem;
			font-size: 0.875rem;
		}
	}
</style>
