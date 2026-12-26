<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Play from '@lucide/svelte/icons/play';
	import { API_BASE, exampleUrl, sample, type Endpoint, type Field, type Language } from '$lib/api/v1';
	import { unfold } from '$lib/motion';
	import { apiKey } from '$lib/stores/apikey.svelte';
	import Snippet from './Snippet.svelte';

	/** One call of the API: what it takes, how it is written, and for reads, what it answers. */
	let { id, endpoint: e, origin, language, canRun }: { id: string; endpoint: Endpoint; origin: string; language: Language; canRun: boolean } = $props();

	let open = $state(false);
	const uid = $props.id();
	const TYPES: Record<Field['type'], string> = {
		text: 'text', number: 'number', integer: 'whole number', boolean: 'true or false', date: 'date', time: 'date and time', id: 'id', book: 'book', books: 'list of books', tags: 'list of words', objects: 'list of objects'
	};
	const parts = $derived(
		[['In the path', e.params], ['In the address', e.query], ['In the body', e.body]].filter((p): p is [string, Record<string, Field>] => Boolean(p[1] && Object.keys(p[1]).length))
	);
	const needsKey = $derived(e.access !== 'public');
	const key = $derived(needsKey ? apiKey.value || 'trt_your_key' : null);
	const hide = (text: string) => (apiKey.value ? text.replaceAll(apiKey.value, `trt_…${apiKey.value.slice(-4)}`) : text);
	const code = $derived(sample(language, e, exampleUrl(origin, e), key));

	// svelte-ignore state_referenced_locally -- a place to start from; the reader edits it
	let address = $state(exampleUrl('', e));
	let running = $state(false);
	let answer = $state<{ ok: boolean; line: string; text: string } | null>(null);

	async function run(event: SubmitEvent) {
		event.preventDefault();
		if (running) return;
		running = true;
		const began = performance.now();
		try {
			const response = await fetch(address, { headers: apiKey.value ? { authorization: `Bearer ${apiKey.value}` } : {} });
			const text = (await response.text()).trim();
			answer = { ok: response.ok, line: `${response.status}, in ${Math.round(performance.now() - began)} ms`, text: text.length > 20_000 ? `${text.slice(0, 20_000)}\n…` : text };
		} catch {
			answer = { ok: false, line: 'No answer', text: 'You appear to be offline.' };
		} finally {
			running = false;
		}
	}
</script>

<article {id} class={{ open }}>
	<h4>
		<button type="button" aria-expanded={open} aria-controls="{uid}-more" onclick={() => (open = !open)}>
			<span class="verb" data-verb={e.method}>{e.method}</span>
			<span class="what"><span>{e.title}</span><code>{e.path}</code></span>
			<ChevronDown size={18} />
		</button>
	</h4>
	{#if open}
		<div id="{uid}-more" class="more" transition:unfold>
			{#if e.about}<p>{e.about}</p>{/if}
			{#each parts as [where, fields] (where)}
				<div class="fields">
					<h5>{where}</h5>
					<dl>
						{#each Object.entries(fields) as [name, f] (name)}
							<div>
								<dt><code>{name}</code><small>{TYPES[f.type]}{f.required ? ', required' : ''}</small></dt>
								<dd>{f.about}{#if f.values}{' '}<span class="values">{#each f.values as v, i (v)}{i ? ', ' : ''}<code>{v}</code>{/each}</span>{/if}</dd>
							</div>
						{/each}
					</dl>
				</div>
			{/each}
			<Snippet text={code} shown={hide(code)} label="Copy this example" />
			{#if e.formats}<p>Also as {#each e.formats as f, i (f)}{i ? ' or ' : ''}<code>.{f}</code>{/each}, added to the end of the path.</p>{/if}
			{#if e.method === 'GET' && canRun}
				<form onsubmit={run}>
					<label class="sr-only" for="{uid}-address">Address to try</label>
					<input id="{uid}-address" class="input" autocapitalize="none" autocomplete="off" spellcheck="false" bind:value={address} pattern="{API_BASE}/.*" title="An address that starts with {API_BASE}/" />
					<button type="submit" class="btn" disabled={running || (needsKey && !apiKey.value)}><Play size={14} />{running ? 'Asking…' : 'Try it'}</button>
				</form>
				{#if needsKey && !apiKey.value}<p>Paste a key at the top of the page to try this one.</p>{/if}
				{#if answer}
					<div class="answer" role="status" transition:unfold>
						<p class={{ bad: !answer.ok }}>{answer.line}</p>
						<Snippet text={answer.text} label="Copy the answer" />
					</div>
				{/if}
			{/if}
		</div>
	{/if}
</article>

<style>
	article {
		scroll-margin-top: calc(var(--header-h) + 1rem);
	}
	h4 {
		font: inherit;
	}
	h4 button {
		display: grid;
		grid-template-columns: 4rem minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		min-height: 3.25rem;
		padding-block: 0.625rem;
		text-align: left;
	}
	h4 button > :global(svg) {
		color: var(--hint);
		transition: rotate 0.35s var(--ease), color 0.2s;
	}
	h4 button:hover > :global(svg) {
		color: var(--ink);
	}
	.open h4 button > :global(svg) {
		rotate: 180deg;
	}
	.verb {
		--hue: var(--sky);
		--tint: var(--sky-tint);
		justify-self: start;
		padding: 0.1875rem 0.4375rem;
		border-radius: 0.4375rem;
		background: var(--tint);
		color: var(--hue);
		font: 400 0.6875rem/1.3 var(--mono);
	}
	.verb[data-verb='POST'] {
		--hue: var(--sage);
		--tint: var(--sage-tint);
	}
	.verb:is([data-verb='PATCH'], [data-verb='PUT']) {
		--hue: var(--butter);
		--tint: var(--butter-tint);
	}
	.verb[data-verb='DELETE'] {
		--hue: var(--rose);
		--tint: var(--rose-tint);
	}
	.what {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.125rem 1rem;
		font: 480 0.9375rem/1.4 var(--ui);
	}
	.what code {
		font: 400 0.8125rem/1.4 var(--mono);
		color: var(--hint);
		overflow-wrap: anywhere;
	}
	.more {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.125rem;
		padding: 0.25rem 0 1.75rem;
	}
	p {
		max-width: 38rem;
		font-size: 0.875rem;
		color: var(--muted);
		text-wrap: pretty;
	}
	h5 {
		padding-bottom: 0.5rem;
		font: 520 0.8125rem/1.4 var(--ui);
	}
	dl > div {
		display: grid;
		grid-template-columns: minmax(8rem, 13rem) minmax(0, 1fr);
		gap: 0.125rem 1.25rem;
		padding-block: 0.5rem;
		border-top: 1px solid;
		border-image: var(--hair);
		font-size: 0.875rem;
	}
	dt {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 0.5rem;
	}
	dt small {
		font-size: 0.75rem;
		color: var(--hint);
	}
	dd {
		color: var(--muted);
	}
	code {
		font: 0.8125rem var(--mono);
	}
	.values {
		color: var(--hint);
	}
	.values code {
		color: var(--ink);
	}
	form {
		display: flex;
		gap: 0.5rem;
	}
	form .input {
		font: 0.8125rem/1.5 var(--mono);
	}
	.answer {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.5rem;
	}
	.answer p {
		color: var(--ok);
	}
	.answer .bad {
		color: var(--danger);
	}
	.answer :global(pre) {
		max-height: 24rem;
		overflow: auto;
	}
	@media (max-width: 599px) {
		dl > div {
			grid-template-columns: minmax(0, 1fr);
		}
		h4 button {
			grid-template-columns: 3.5rem minmax(0, 1fr) auto;
		}
	}
</style>
