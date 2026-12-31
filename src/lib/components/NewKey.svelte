<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { createApiKey } from '$lib/api/mutations';
	import { longDate } from '$lib/format';
	import { swap } from '$lib/motion';
	import { siteOrigin } from '$lib/site';
	import { apiKey } from '$lib/stores/apikey.svelte';
	import { buzz } from '$lib/touch';
	import Eye from './Eye.svelte';
	import Note from './Note.svelte';
	import Sheet from './Sheet.svelte';
	import Snippet from './Snippet.svelte';

	/** Makes a key, and then shows it. Only its hash is stored, so this is the one time that can be done. */
	let { onmade, onclose }: { onmade: () => void; onclose: () => void } = $props();

	const RIGHTS = [[false, 'Only read'], [true, 'Read and change']] as const;
	const SPANS = [[null, 'No end'], [30, '30 days'], [90, '90 days'], [365, '1 year']] as const;

	let name = $state('');
	let canWrite = $state(false);
	let days = $state<number | null>(null);
	let busy = $state(false);
	let error = $state('');
	let box = $state<HTMLInputElement>();
	const until = $derived(days === null ? null : longDate(new Date(Date.now() + days * 86_400_000).toISOString()));

	let made = $state<{ name: string; key: string } | null>(null);
	/** It is on the clipboard, or was marked by hand. */
	let copied = $state(false);
	/** They were about to go without it. */
	let warned = $state(false);
	const test = $derived(made ? `curl ${siteOrigin()}/api/v1/me \\\n  -H "Authorization: Bearer ${made.key}"` : '');

	async function create(event: SubmitEvent) {
		event.preventDefault();
		if (busy || made || !auth.userId) return;
		if (!name.trim()) {
			error = 'Name it first, so that you know later which one this is.';
			box?.focus();
			return;
		}
		const owner = auth.userId;
		busy = true;
		error = '';
		try {
			const result = await createApiKey(name.trim(), canWrite, days);
			if (owner !== auth.userId) return;
			if (!result.ok) throw new Error(result.message);
			made = { name: result.name, key: result.key };
			apiKey.value = result.key;
			buzz('tap');
			onmade();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	function leave() {
		if (busy) return;
		if (made && !copied && !warned) return void (warned = true);
		onclose();
	}

	const formId = $props.id();
</script>

{#snippet choice(label: string, options: readonly (readonly [unknown, string])[], now: unknown, choose: (value: never) => void)}
	<div class={['segments', { many: options.length > 3 }]} role="radiogroup" aria-label={label} style:--at={options.findIndex(([value]) => value === now)} style:--of={options.length}>
		{#each options as [value, words] (value)}
			<button type="button" role="radio" disabled={busy} aria-checked={now === value} onclick={() => (buzz('tick'), choose(value as never))}>{words}</button>
		{/each}
	</div>
{/snippet}

<Sheet title={made ? 'Copy your key now' : 'New key'} onclose={leave}>
	{#if made}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="made" role="status" oncopy={() => { if (made && getSelection()?.toString().includes(made.key)) copied = true; }} in:swap>
			<Note tone="warn" of={warned && !copied ? 'You have not copied it yet, and it cannot be shown again.' : 'This is the only time it is shown. Treat it like a password.'} />
			<Snippet text={made.key} label="Copy the key" wrap oncopy={() => (copied = true)} />
			<div>
				<h3>See whether it works</h3>
				<p>Paste this into a terminal. Your name should come back.</p>
			</div>
			<Snippet text={test} shown={test.replace(made.key, `trt_…${made.key.slice(-4)}`)} label="Copy the command" tongue="curl" oncopy={() => (copied = true)} />
		</div>
	{:else}
		<form id={formId} onsubmit={create}>
			<label class="field">
				<span>Name</span>
				<input class="input" data-autofocus disabled={busy} maxlength="60" autocomplete="off" placeholder="What will use it?" bind:this={box} bind:value={name} />
			</label>
			<div>
				<span class="label">What it may do</span>
				{@render choice('What it may do', RIGHTS, canWrite, (to) => (canWrite = to))}
				<p class="help">{#key canWrite}<span in:swap>{canWrite ? 'Everything you can do with your library here: log, shelve, write and delete.' : 'Enough for a spreadsheet, a website or a backup.'}</span>{/key}</p>
			</div>
			<div>
				<span class="label">How long it works</span>
				{@render choice('How long it works', SPANS, days, (to) => (days = to))}
				<p class="help">{#key until}<span in:swap>{until ? `Until ${until}.` : 'Until you delete it.'}</span>{/key}</p>
			</div>
			<Note of={error} />
		</form>
	{/if}
	{#snippet footer()}
		{#if made}
			<button type="button" class={['btn btn--block', { 'btn--primary': copied }]} onclick={leave}>{#if copied}<Check size={15} />Done{:else if warned}Close without it{:else}Done{/if}</button>
		{:else}
			<button type="submit" form={formId} class="btn btn--primary btn--block" disabled={busy}>{#if busy}<Eye open={1} from={0} mood="reading" size={16} />Making…{:else}<KeyRound size={15} />Create key{/if}</button>
		{/if}
	{/snippet}
</Sheet>

<style>
	form,
	.made {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.125rem;
		padding-bottom: 0.5rem;
	}
	.made {
		gap: 0.75rem;
	}
	.many > button {
		padding-inline: 0.25rem;
	}
	.help span {
		display: block;
	}
	h3 {
		margin-top: 0.5rem;
		font: 520 0.9375rem/1.4 var(--ui);
	}
	.made p {
		font-size: 0.8125rem;
		color: var(--hint);
	}
</style>
