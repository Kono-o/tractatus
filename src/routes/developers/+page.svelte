<script lang="ts">
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import Braces from '@lucide/svelte/icons/braces';
	import ChartNoAxesColumn from '@lucide/svelte/icons/chart-no-axes-column';
	import FileText from '@lucide/svelte/icons/file-text';
	import Globe from '@lucide/svelte/icons/globe';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import Layers from '@lucide/svelte/icons/layers';
	import LifeBuoy from '@lucide/svelte/icons/life-buoy';
	import ListIcon from '@lucide/svelte/icons/list';
	import NotebookPen from '@lucide/svelte/icons/notebook-pen';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import Users from '@lucide/svelte/icons/users';
	import { page } from '$app/state';
	import { DOCS, PARTS } from '$lib/api/docs';
	import { API_BASE, ENDPOINTS, type Group } from '$lib/api/v1';
	import Demo from '$lib/components/docs/Demo.svelte';
	import KeyField from '$lib/components/docs/KeyField.svelte';
	import Request from '$lib/components/docs/Request.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import { ISSUES } from '$lib/maker';

	const base = $derived(page.url.origin + API_BASE);
	const ICONS: Record<Group, typeof Globe> = { Diary: NotebookPen, Shelf: Bookmark, Essays: PenLine, Lists: ListIcon, Account: ChartNoAxesColumn, People: Users, Public: Globe, Batch: Layers };
	const tools = $derived([
		{ icon: Braces, name: 'OpenAPI', about: 'For Postman, code generators and custom GPTs.', href: `${base}/openapi.json` },
		{ icon: FileText, name: 'All of this as one file', about: 'In markdown, for an AI assistant to read.', href: '/developers.md' },
		{ icon: LifeBuoy, name: 'Something missing?', about: 'Ask for it on GitHub.', href: ISSUES }
	]);
</script>

<Meta title="API" image="/api/og?of=developers" description="Read and write your diary, shelf, essays and lists from a script, a spreadsheet or another app." />

<header>
	<h1>Take it with you</h1>
	<p>Your diary, shelf, essays and lists, from a script, a spreadsheet or any other app. What you can do with your library here, a program of yours can do too.</p>
	<div>
		<a class="btn btn--primary" href="/settings#keys"><KeyRound size={15} />Get a key</a>
		<a class="btn" href="{DOCS}/examples">Things to make</a>
	</div>
</header>

<Demo />

<section class="first">
	<h2>Your first call</h2>
	<ol>
		<li>
			<h3>Get a key</h3>
			<p><a class="link" href="/settings#keys">Make one in Settings</a> and paste it here. The examples will use it. It stays in this tab, and closing the tab forgets it.</p>
			<KeyField />
		</li>
		<li>
			<h3>Ask who you are</h3>
			<p>Paste this into a terminal. If your name comes back, everything works. There is nothing to install.</p>
			<Request endpoint={ENDPOINTS.me} url="{base}/me" />
		</li>
		<li>
			<h3>Log a book</h3>
			<p>A title is enough. The author, the cover and the rest are looked up for you, and it is in your diary before you have switched windows.</p>
			<Request endpoint={ENDPOINTS.logBook} url="{base}/me/diary" />
		</li>
	</ol>
</section>

<section>
	<h2>Every call</h2>
	<ul class="parts">
		{#each PARTS as part (part.href)}
			{const Icon = $derived(ICONS[part.name])}
			<li data-hue={part.hue}>
				<a href={part.href}>
					<span class="tile"><Icon size={18} /></span>
					<span><b>{part.name}</b><small>{part.about}</small></span>
				</a>
			</li>
		{/each}
	</ul>
</section>

<section>
	<h2>For your tools</h2>
	<ul class="tools">
		{#each tools as { icon: Icon, name, about, href } (name)}
			<li><a {href} target="_blank" rel="noopener"><Icon size={18} /><span><b>{name}</b><small>{about}</small></span></a></li>
		{/each}
	</ul>
</section>

<style>
	header {
		padding-block: clamp(1.75rem, 6vw, 4rem) clamp(1.75rem, 4vw, 2.75rem);
	}
	h1 {
		font-size: clamp(2.375rem, 1.6rem + 3vw, 3.75rem);
		font-weight: 370;
		line-height: 1.02;
		letter-spacing: -0.032em;
	}
	header p {
		max-width: 36rem;
		margin-top: 0.875rem;
		font: 400 1.125rem/1.5 var(--text);
		color: var(--muted);
		text-wrap: pretty;
	}
	header div {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		padding-top: 1.375rem;
	}
	section {
		padding-top: clamp(2.5rem, 6vw, 4rem);
	}
	h2 {
		padding-bottom: 1rem;
		font-size: 1.625rem;
		font-weight: 390;
		letter-spacing: -0.022em;
	}
	ol {
		display: grid;
		gap: 2rem;
		counter-reset: step;
	}
	ol li {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 0.75rem;
		padding-left: 2.75rem;
		counter-increment: step;
	}
	ol li::before {
		content: counter(step);
		position: absolute;
		left: 0;
		display: grid;
		place-items: center;
		width: 1.875rem;
		height: 1.875rem;
		border-radius: 50%;
		background: var(--btn);
		box-shadow: var(--rim);
		font: 520 0.875rem/1 var(--ui);
	}
	h3 {
		font-size: 1.25rem;
		line-height: 1.875rem;
	}
	/* The number stands beside the words, and what is below them has the whole width. */
	@media (max-width: 599px) {
		ol li {
			padding-left: 0;
		}
		ol li > :global(:nth-child(-n + 2)) {
			margin-left: 2.75rem;
		}
	}
	li p {
		max-width: 38rem;
		margin-top: -0.5rem;
		font-size: 0.9375rem;
		color: var(--muted);
		text-wrap: pretty;
	}
	.parts,
	.tools {
		display: grid;
		gap: 0.625rem;
	}
	.parts a,
	.tools a {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		height: 100%;
		padding: 0.875rem;
		border-radius: 1.25rem;
		background: var(--card);
		box-shadow: inset 0 0 0 1px var(--rule);
		transition: background-color 0.25s, box-shadow 0.4s, scale 0.3s var(--spring);
	}
	.tools a {
		padding-left: 1.125rem;
	}
	.tools :global(svg) {
		flex: none;
		color: var(--hint);
		transition: color 0.2s;
	}
	:is(.parts, .tools) a:active {
		scale: 0.98;
	}
	b {
		display: block;
		font: 540 0.9375rem/1.4 var(--ui);
	}
	small {
		display: block;
		font-size: 0.8125rem;
		line-height: 1.45;
		color: var(--muted);
		text-wrap: pretty;
	}
	@media (hover: hover) {
		.parts a:hover {
			background: color-mix(in srgb, var(--tint) 55%, var(--card));
			box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--hue) 26%, transparent), 0 1rem 2.5rem -1.5rem color-mix(in srgb, var(--hue) 55%, transparent);
		}
		.parts a:hover .tile {
			scale: 1.08;
			rotate: -5deg;
		}
		.tools a:hover {
			background: var(--surf);
		}
		.tools a:hover :global(svg) {
			color: var(--ink);
		}
	}
	@media (min-width: 640px) {
		.parts {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 860px) {
		.tools {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 1240px) {
		ol li {
			grid-template-columns: minmax(0, 4fr) minmax(0, 5fr);
			column-gap: 2.5rem;
		}
		ol li > :global(:nth-child(n + 3)) {
			grid-column: 2;
			grid-row: 1 / span 3;
		}
		.first li h3,
		.first li p {
			grid-column: 1;
		}
	}
</style>
