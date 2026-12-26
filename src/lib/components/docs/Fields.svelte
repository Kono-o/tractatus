<script lang="ts">
	import type { Property } from '$lib/api/things';
	import type { Field } from '$lib/api/v1';
	import { THINGS } from '$lib/api/things';
	import { DOCS } from '$lib/api/docs';

	/** Names, what may stand there, and what it means: of what is sent, or of what comes back. */
	let { of }: { of: Record<string, Field | Property> } = $props();

	const WORDS: Record<string, string> = {
		integer: 'whole number', boolean: 'true or false', time: 'date and time', books: 'list of books', tags: 'list of words', words: 'list of words', numbers: 'list of numbers', objects: 'list of objects', link: 'address'
	};
	const isProperty = (f: Field | Property): f is Property => Array.isArray(f);
	const rows = $derived(
		Object.entries(of).map(([name, f]) => {
			if (!isProperty(f)) return { name, about: f.about, kind: WORDS[f.type] ?? f.type, required: f.required, values: f.values };
			const [kind, about, thing] = f;
			const plain = kind.replace('?', '');
			return { name, about, kind: WORDS[plain] ?? plain, maybe: kind.endsWith('?'), many: plain === 'objects', thing };
		})
	);
</script>

<dl>
	{#each rows as { name, about, kind, required, values, maybe, many, thing } (name)}
		<div>
			<dt>
				<code>{name}</code>
				<small>
					{#if thing}{const it = $derived(THINGS[thing])}{many ? 'list of ' : ''}<a class="link" href="{DOCS}/{it.part.toLowerCase()}#a-{thing}">{many ? it.many : it.name}</a>{:else}{kind}{/if}{#if maybe}{' or null'}{/if}{#if required}, <b>required</b>{/if}
				</small>
			</dt>
			<dd>{about}{#if values}{' '}<span class="values">{#each values as v, i (v)}{i ? ', ' : ''}<code>{v}</code>{/each}</span>{/if}</dd>
		</div>
	{/each}
</dl>

<style>
	dl > div {
		padding-block: 0.625rem;
	}
	dl > div + div {
		border-top: 1px solid;
		border-image: var(--hair);
	}
	dt {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 0.625rem;
	}
	code {
		font: 0.8125rem/1.5 var(--mono);
		color: var(--ink);
	}
	small {
		font-size: 0.75rem;
		color: var(--hint);
	}
	small b {
		font-weight: 520;
		color: var(--apricot);
	}
	dd {
		font-size: 0.875rem;
		color: var(--muted);
		text-wrap: pretty;
	}
	.values {
		color: var(--hint);
	}
</style>
