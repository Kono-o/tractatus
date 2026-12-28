<script lang="ts">
	import Globe from '@lucide/svelte/icons/globe';
	import type { LinkRef } from '$lib/api/schema';
	import { embedHtml, embedOf } from '$lib/markdown/embeds';
	import { players } from '$lib/markdown/players';
	import { theme } from '$lib/stores/theme.svelte';

	/**
	 * A link to somewhere else under a message or a comment: a video or a song that plays where it
	 * stands, or what the page says about itself. `quiet` asks nothing of other sites, for what comes
	 * from a stranger.
	 */
	let { of, quiet = false }: { of: LinkRef; quiet?: boolean } = $props();
	const site = $derived(URL.canParse(of.url) ? new URL(of.url).hostname.replace(/^www\./, '') : of.url);
	const embed = $derived(quiet ? null : embedOf(of.url));
	let missing = $state(false);
</script>

<div class={['linked', embed?.kind]}>
	{#if embed}
		<!-- Our own markup; the address in it is escaped. -->
		<div class="prose" {@attach (node) => players(node, theme.light ? 'light' : 'dark')}>{#key of.url}{@html embedHtml(of.url)}{/key}</div>
	{/if}
	{#if !embed || (of.title && embed.kind !== 'player' && embed.kind !== 'post')}
		<a href={of.url} target="_blank" rel="noopener noreferrer nofollow ugc" class={{ bare: !of.title && !of.image }}>
			{#if !embed && of.image && !quiet && !missing}<img src={of.image} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror={() => (missing = true)} />{/if}
			<span>
				{#if of.title}<b>{of.title}</b>{/if}
				{#if of.description && !embed}<span class="about">{of.description}</span>{/if}
				<small>{#if !embed}<Globe size={12} />{/if}{embed && of.description ? of.description : site}</small>
			</span>
		</a>
	{/if}
</div>

<style>
	.linked {
		overflow: hidden;
		max-width: 28rem;
		border-radius: 1rem;
		background: var(--surf);
	}
	.linked.audio {
		background: none;
	}
	.prose {
		font-size: 1rem;
	}
	.linked :global(.embed) {
		border-radius: 0;
	}
	.linked :global(.embed--tall) {
		max-width: none;
		max-height: 26rem;
		width: 100%;
	}
	.linked a {
		display: block;
		color: inherit;
		text-decoration: none;
		transition: background-color 0.2s;
	}
	@media (hover: hover) {
		.linked > a:hover {
			background: var(--raised);
		}
	}
	img {
		width: 100%;
		aspect-ratio: 1200 / 630;
		object-fit: cover;
		/* Faces are near the top of a tall one. */
		object-position: 50% 22%;
	}
	a > span {
		display: grid;
		gap: 0.1875rem;
		padding: 0.6875rem 0.875rem 0.75rem;
	}
	b,
	.about {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	b {
		font: 430 1rem/1.25 var(--title);
		letter-spacing: -0.012em;
		color: var(--ink);
	}
	.about {
		font: 400 0.8125rem/1.4 var(--ui);
		color: var(--muted);
	}
	small {
		display: flex;
		align-items: center;
		gap: 0.3125rem;
		min-width: 0;
		font: 400 0.8125rem/1.45 var(--ui);
		color: var(--hint);
	}
	small :global(svg) {
		flex: none;
	}
</style>
