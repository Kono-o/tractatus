<script lang="ts">
	import KeyRound from '@lucide/svelte/icons/key-round';
	import Play from '@lucide/svelte/icons/play';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import { page } from '$app/state';
	import { DOCS } from '$lib/api/docs';
	import { THINGS, one } from '$lib/api/things';
	import { API_BASE, exampleUrl, type Endpoint, type Field } from '$lib/api/v1';
	import { swap } from '$lib/motion';
	import { apiKey } from '$lib/stores/apikey.svelte';
	import { docs } from '$lib/stores/docs.svelte';
	import Eye from '../Eye.svelte';
	import Snippet from '../Snippet.svelte';
	import Fields from './Fields.svelte';
	import KeyField from './KeyField.svelte';
	import Request from './Request.svelte';

	/** One call of the API: what it takes and what comes back in words, and beside them in code. What only reads can be tried. */
	let { id, endpoint: e, answer }: { id: string; endpoint: Endpoint; answer: { status: number; body: unknown } } = $props();

	const parts = $derived(
		[['In the path', e.params], ['In the address', e.query], ['In the body', e.body]].filter((p): p is [string, Record<string, Field>] => Boolean(p[1] && Object.keys(p[1]).length))
	);
	const thing = $derived(e.gives && THINGS[e.gives]);
	const needsKey = $derived(e.access !== 'public');
	const example = $derived(JSON.stringify(answer.body, null, 2));

	/** What the reader typed, once they have. */
	let typed = $state<string | null>(null);
	const address = $derived(typed ?? exampleUrl('', e, needsKey ? {} : { ...docs.someone }));
	let running = $state(false);
	let live = $state<{ ok: boolean; status: string; took: string; text: string } | null>(null);
	const uid = $props.id();

	$effect(() => {
		// A previous response can contain private data from the old key.
		void apiKey.value;
		live = null;
	});

	async function run(event: SubmitEvent) {
		event.preventDefault();
		if (running) return;
		running = true;
		const key = apiKey.value;
		const began = performance.now();
		try {
			const response = await fetch(address, { mode: 'same-origin', headers: key ? { authorization: `Bearer ${key}` } : {} });
			const text = (await response.text()).trim();
			if (key !== apiKey.value) return;
			live = { ok: response.ok, status: String(response.status), took: `in ${Math.round(performance.now() - began)} ms`, text: text.length > 20_000 ? `${text.slice(0, 20_000)}\n…` : text };
		} catch {
			if (key !== apiKey.value) return;
			live = { ok: false, status: 'No answer', took: '', text: 'You appear to be offline.' };
		} finally {
			running = false;
		}
	}
</script>

{#snippet head()}
	<div class={['state', { bad: live && !live.ok }]} role="status">
		{#key live}
			<span in:swap><i></i><b>{live?.status ?? answer.status}</b>{live ? live.took : 'What comes back'}</span>
		{/key}
	</div>
	{#if live}<button type="button" class="again" onclick={() => (live = null)}><Undo2 size={13} />Example</button>{/if}
{/snippet}

<article {id} data-call>
	<div class="words">
		<h2><a href="#{id}">{e.title}</a></h2>
		<p class="route"><span class="verb" data-verb={e.method}>{e.method}</span><code>{e.path}</code></p>
		{#if e.about}<p>{e.about}</p>{/if}
		<p class="who"><KeyRound size={14} />{e.access === 'public' ? 'Needs no key.' : e.access === 'read' ? 'Any key will do.' : 'Needs a key that can change things.'}</p>
		{#each parts as [where, fields] (where)}
			<div>
				<h3>{where}</h3>
				<Fields of={fields} />
			</div>
		{/each}
		<div>
			<h3>What comes back</h3>
			<p>
				{#if thing}{e.many ? 'A page of ' : `${one(thing)[0].toUpperCase()}${one(thing).slice(1, -thing.name.length)}`}<a class="link" href="{DOCS}/{thing.part.toLowerCase()}#a-{e.gives}">{e.many ? thing.many : thing.name}</a>.{' '}{/if}{#if e.says}{e.says[0].toUpperCase()}{e.says.slice(1)}{/if}
				{#if e.formats}Also as {#each e.formats as f, i (f)}{i ? ' or ' : ''}<code>.{f}</code>{/each}, added to the end of the path.{/if}
			</p>
		</div>
	</div>

	<div class="code">
		<Request endpoint={e} url={exampleUrl(page.url.origin, e)} />
		{#if e.method === 'GET'}
			{#if needsKey && !apiKey.value}
				<details>
					<summary class="btn"><Play size={14} />Try it</summary>
					<p>Paste a key to see your own answer. It stays in this tab. <a class="link" href="/keys">Make one</a>.</p>
					<KeyField />
				</details>
			{:else}
				<form onsubmit={run}>
					<label class="sr-only" for="{uid}-address">Address to try</label>
					<input
						id="{uid}-address"
						class="input"
						autocapitalize="none"
						autocomplete="off"
						spellcheck="false"
						bind:value={() => address, (v) => (typed = v)}
						required
						pattern="{API_BASE}/.*"
						title="An address that starts with {API_BASE}/"
					/>
					<button type="submit" class="btn btn--primary" disabled={running}>{#if running}<Eye open={1} from={0} mood="reading" size={15} />Asking…{:else}<Play size={14} />Try it{/if}</button>
				</form>
			{/if}
		{/if}
		<Snippet text={live?.text ?? example} tongue={live && !/^[[{]/.test(live.text) ? undefined : 'json'} label="Copy the answer" tall {head} />
	</div>
</article>

<style>
	article {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.5rem 2.5rem;
		padding-block: 2.25rem;
		scroll-margin-top: calc(var(--header-h) + var(--safe-top));
	}
	.words,
	.code {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 0.875rem;
		min-width: 0;
	}
	h2 {
		font-size: 1.5rem;
		font-weight: 400;
		letter-spacing: -0.02em;
	}
	h3 {
		padding-top: 0.625rem;
		font: 520 0.875rem/1.4 var(--ui);
		letter-spacing: 0;
	}
	p {
		max-width: 38rem;
		font-size: 0.9375rem;
		color: var(--muted);
		text-wrap: pretty;
	}
	.route {
		display: flex;
		align-items: center;
		gap: 0.625rem;
	}
	.route code {
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	code {
		font: 0.8125rem/1.5 var(--mono);
	}
	.verb {
		--hue: var(--sky);
		--tint: var(--sky-tint);
		flex: none;
		padding: 0.1875rem 0.5rem;
		border-radius: 0.5rem;
		background: var(--tint);
		color: var(--hue);
		font: 400 0.6875rem/1.3 var(--mono);
	}
	.verb[data-verb='POST'] {
		--hue: var(--sage);
		--tint: var(--sage-tint);
	}
	.verb:is([data-verb='PATCH'], [data-verb='PUT']) {
		--hue: var(--aqua);
		--tint: var(--aqua-tint);
	}
	.verb[data-verb='DELETE'] {
		--hue: var(--violet);
		--tint: var(--violet-tint);
	}
	.who {
		display: flex;
		align-items: center;
		gap: 0.4375rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	form {
		display: flex;
		gap: 0.5rem;
	}
	form .input {
		min-height: 2.375rem;
		border-radius: 99px;
		padding: 0.375rem 1rem;
		font: 0.8125rem/1.5 var(--mono);
	}
	details p {
		padding-block: 0.75rem 0.625rem;
		font-size: 0.8125rem;
	}
	summary {
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	.state {
		flex: 1;
		min-width: 0;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.state span {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.state b {
		font: 400 0.8125rem/1.4 var(--mono);
		color: var(--ink);
	}
	.state i {
		width: 0.4375rem;
		height: 0.4375rem;
		border-radius: 50%;
		background: var(--ok);
	}
	.bad i {
		background: var(--danger);
	}
	.again {
		display: inline-flex;
		align-items: center;
		gap: 0.3125rem;
		min-height: 2rem;
		padding-inline: 0.5rem;
		font: 480 0.8125rem/1.4 var(--ui);
		color: var(--hint);
		transition: color 0.2s;
	}
	.again:hover {
		color: var(--ink);
	}
	/* The code stays beside the words for as long as there are any. */
	@media (min-width: 1240px) {
		article {
			grid-template-columns: minmax(0, 4fr) minmax(0, 5fr);
			padding-block: 3rem;
		}
		.code {
			position: sticky;
			top: calc(var(--header-h) + 1.5rem);
			align-self: start;
		}
	}
</style>
