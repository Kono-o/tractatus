<script lang="ts">
	import { ISSUES } from '$lib/maker';
	import { page } from '$app/state';
	import { API_BASE, ENDPOINTS, GROUPS, LANGUAGES, sample, type Group, type Language } from '$lib/api/v1';
	import { auth } from '$lib/api/auth.svelte';
	import EndpointRow from '$lib/components/EndpointRow.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Snippet from '$lib/components/Snippet.svelte';
	import { swap } from '$lib/motion';
	import { isNativeApp } from '$lib/native';
	import { siteOrigin } from '$lib/site';
	import { apiKey } from '$lib/stores/apikey.svelte';

	/** The app on a phone is served from the phone; the API is not. */
	const origin = $derived(isNativeApp() ? siteOrigin() : page.url.origin);
	const base = $derived(origin + API_BASE);
	let language = $state<Language>('curl');

	const key = $derived(apiKey.value || 'trt_your_key');
	const hide = (text: string) => (apiKey.value ? text.replaceAll(apiKey.value, `trt_…${apiKey.value.slice(-4)}`) : text);
	const user = $derived(auth.username ?? 'ada');
	const groups = Object.entries(GROUPS).map(([name, about]) => ({ name: name as Group, about, calls: Object.entries(ENDPOINTS).filter(([, e]) => e.group === name) }));

	const first = $derived(sample(language, ENDPOINTS.logBook, `${base}/me/diary`, key));
	const recipes = $derived([
		{
			title: 'Your diary in a spreadsheet', hue: 'sage',
			text: 'In a cell of Google Sheets. It refreshes by itself. Use a key that can only read, because it is part of the address.',
			code: `=IMPORTDATA("${base}/me/diary.csv?key=${key}")`
		},
		{
			title: 'Publish a markdown file', hue: 'lilac',
			text: 'Title, tags and summary come from the front matter, so notes from Obsidian and posts from Hugo or Jekyll go as they are.',
			code: `curl "${base}/me/essays" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: text/markdown" \\\n  --data-binary @essay.md`
		},
		{
			title: 'What you are reading, on your own site', hue: 'sky',
			text: 'Profiles are public, so this needs no key and can run in the browser.',
			code: `const { items } = await fetch(\n  '${base}/users/${user}/diary?limit=5'\n).then((r) => r.json());\n\nconst reading = items.filter((book) => !book.endDate);`
		},
		{
			title: 'A backup every night', hue: 'apricot',
			text: 'One line in crontab. The zip has your essays as markdown and your diary and shelf as spreadsheets.',
			code: `0 3 * * * curl -s -o ~/tractatus.zip -H "Authorization: Bearer ${key}" "${base}/me/export.zip"`
		},
		{
			title: 'Add a book from your phone', hue: 'rose',
			text: 'In Shortcuts on an iPhone: Ask for Input, then Get Contents of URL with this address, the method POST, the header Authorization, and a JSON field book holding the answer.',
			code: `${base}/me/shelf`
		},
		{
			title: 'Keep something else up to date', hue: 'butter',
			text: 'Ask what changed, keep the next you are given, and send it as since the next time. An empty answer means nothing did.',
			code: `curl "${base}/me/changes?since=2026-01-01" \\\n  -H "Authorization: Bearer ${key}"`
		}
	]);

	const manners: [string, string][] = [
		['Books', 'Wherever a book is wanted, a title, an ISBN or an Open Library id will do. Add the author when a title is common: “Emma Austen”.'],
		['Sending', 'JSON, whether or not you say so in a header. A plain form works too. A misspelt field is refused and told what it should have been, never ignored.'],
		['Answers', 'JSON, with the same names the app uses. Whatever has a page here also has its url. Lists come as items, with hasMore and a nextCursor to send back as cursor.'],
		['Less, or other shapes', 'Add ?fields=title,rating to get only those. Add .csv to the path of a list for a spreadsheet, or .md to an essay for a file.'],
		['When it goes wrong', 'The status says what kind of trouble: 401 the key, 403 what it may do, 404 nothing there, 409 it changed meanwhile, 422 what you sent, 429 too fast. The body is always {"error": {"code", "message", "field"}}, and the message is written to be read.'],
		['Limits', '300 requests a minute for each key, and the limits the app itself has: 60 changes to the diary an hour, for one. For many books at once use /me/import.'],
		['Asking again', 'Every answer has an ETag. Send it back as If-None-Match and you get an empty 304 while nothing has changed.'],
		['Keys', 'A key acts as you, but it cannot change your password, rename you, make other keys or delete your account. Delete one in Settings and it stops at once.']
	];
</script>

<Meta title="API" image="/api/og?of=developers" description="Read and write your diary, shelf, essays and lists from a script, a spreadsheet or another app." />

<div class="shell page">
	<header>
		<h1>Take it with you</h1>
		<p>Your diary, shelf, essays and lists, from a script, a spreadsheet or any other app. What you can do with your library here, a program of yours can do too.</p>
	</header>

	<section class="start">
		<div class="steps">
			<ol>
				<li>
					<h2>Get a key</h2>
					<p><a class="link" href="/settings#keys">Make one in Settings</a>, then paste it here. The examples below will use it. It stays in this tab.</p>
					<label class="sr-only" for="api-key">Your key</label>
					<input id="api-key" class="input" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="trt_…" bind:value={() => apiKey.value, (v) => (apiKey.value = v.trim())} />
				</li>
				<li>
					<h2>Use it</h2>
					<p>There is nothing to install and nothing to look up. A title is enough to log a book.</p>
				</li>
			</ol>
		</div>
		<div class="code">
			<div class="segments" role="group" aria-label="Language of the examples">
				{#each LANGUAGES as l (l)}<button type="button" aria-pressed={language === l} onclick={() => (language = l)}>{l}</button>{/each}
			</div>
			{#key language}<div in:swap><Snippet text={first} shown={hide(first)} label="Copy this example" /></div>{/key}
		</div>
	</section>

	<section>
		<h2 class="section-title">Things to make</h2>
		<div class="recipes">
			{#each recipes as r (r.title)}
				<article data-hue={r.hue}>
					<h3>{r.title}</h3>
					<p>{r.text}</p>
					<Snippet text={r.code} shown={hide(r.code)} label="Copy: {r.title}" />
				</article>
			{/each}
		</div>
	</section>

	<section>
		<h2 class="section-title">How it behaves</h2>
		<dl class="manners">
			{#each manners as [name, text] (name)}<div><dt>{name}</dt><dd>{text}</dd></div>{/each}
		</dl>
	</section>

	<section class="reference">
		<div class="aside">
			<h2 class="section-title">Every call</h2>
			<nav aria-label="Parts of the API">
				{#each groups as g (g.name)}<a href="#part-{g.name.toLowerCase()}">{g.name}</a>{/each}
			</nav>
			<p>All of them start with <code>{base}</code>. There is an <a class="link" href="{base}/openapi.json" target="_blank" rel="noopener">OpenAPI file</a> for Postman, code generators and AI assistants.</p>
			<p>Something missing? <a class="link" href={ISSUES} target="_blank" rel="noopener">Ask for it on GitHub</a>.</p>
		</div>
		<div>
			{#each groups as g (g.name)}
				<section class="group" id="part-{g.name.toLowerCase()}">
					<h3>{g.name}</h3>
					<p>{g.about}</p>
					<div class="rows">
						{#each g.calls as [id, endpoint] (id)}<EndpointRow {id} {endpoint} {origin} {language} canRun={!isNativeApp()} />{/each}
					</div>
				</section>
			{/each}
		</div>
	</section>
</div>

<style>
	.page {
		max-width: 68rem;
		padding-bottom: 3rem;
	}
	header {
		padding-block: clamp(2.25rem, 8vh, 4.5rem) clamp(1.75rem, 4vw, 2.75rem);
	}
	h1 {
		font-size: clamp(2.375rem, 1.6rem + 3vw, 3.75rem);
		font-weight: 370;
		line-height: 1.02;
		letter-spacing: -0.032em;
	}
	header p {
		max-width: 36rem;
		margin-top: 1rem;
		font: 400 1.125rem/1.5 var(--text);
		color: var(--muted);
		text-wrap: pretty;
	}
	.page > section {
		padding-block: 1.75rem;
	}
	.page > section > :global(*) {
		min-width: 0;
	}
	.start {
		display: grid;
		gap: 1.75rem 3rem;
	}
	ol {
		display: grid;
		gap: 1.5rem;
		counter-reset: step;
	}
	li {
		position: relative;
		padding-left: 2.75rem;
		counter-increment: step;
	}
	li::before {
		content: counter(step);
		position: absolute;
		left: 0;
		display: grid;
		place-items: center;
		width: 1.875rem;
		height: 1.875rem;
		border-radius: 50%;
		background: var(--surf);
		font: 520 0.875rem/1 var(--ui);
	}
	li h2 {
		font-size: 1.25rem;
		line-height: 1.875rem;
	}
	li p,
	.recipes p,
	.aside p,
	.group > p,
	dd {
		font-size: 0.875rem;
		color: var(--muted);
		text-wrap: pretty;
	}
	li .input {
		margin-top: 0.75rem;
		font-family: var(--mono);
	}
	.code {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 0.75rem;
		min-width: 0;
	}
	.code .segments {
		justify-self: start;
	}
	.recipes {
		display: grid;
		gap: 2rem 2.5rem;
	}
	.recipes article {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 0.375rem;
		min-width: 0;
	}
	.recipes h3::before {
		content: '';
		display: inline-block;
		width: 0.5rem;
		height: 0.5rem;
		margin-right: 0.5rem;
		border-radius: 50%;
		background: var(--hue);
		vertical-align: 0.0625rem;
	}
	.recipes p {
		padding-bottom: 0.5rem;
	}
	.manners {
		display: grid;
		gap: 1.5rem 2.5rem;
	}
	dt {
		padding-bottom: 0.25rem;
		font: 520 0.9375rem/1.4 var(--ui);
	}
	.aside nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin-inline: -0.75rem;
	}
	.aside nav a {
		padding: 0.375rem 0.75rem;
		border-radius: 99px;
		font: 480 0.9375rem/1.4 var(--ui);
		color: var(--muted);
		transition: background-color 0.2s, color 0.2s;
	}
	.aside nav a:hover {
		background: var(--surf);
		color: var(--ink);
	}
	.aside p {
		margin-top: 0.875rem;
		overflow-wrap: anywhere;
	}
	.aside code {
		font: 0.8125rem var(--mono);
	}
	.group {
		scroll-margin-top: calc(var(--header-h) + 1rem);
		padding-block: 1.75rem 0.5rem;
	}
	.group h3 {
		font-size: 1.375rem;
	}
	.group > p {
		padding-block: 0.25rem 0.75rem;
	}
	@media (min-width: 700px) {
		.recipes,
		.manners {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 900px) {
		.start {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
		}
		.reference {
			display: grid;
			grid-template-columns: 13rem minmax(0, 1fr);
			gap: 3rem;
		}
		.aside {
			position: sticky;
			top: calc(var(--header-h) + 1.5rem);
			align-self: start;
		}
		.aside nav {
			flex-direction: column;
			align-items: flex-start;
		}
		.group:first-child {
			padding-top: 0;
		}
	}
</style>
