<script lang="ts">
	import BookOpenText from '@lucide/svelte/icons/book-open-text';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { createApiKey, deleteApiKey } from '$lib/api/mutations';
	import { myApiKeys } from '$lib/api/queries';
	import type { ApiKey } from '$lib/api/schema';
	import { ago, longDate } from '$lib/format';
	import { unfold } from '$lib/motion';
	import { resource } from '$lib/resource.svelte';
	import { apiDocs } from '$lib/site';
	import { apiKey } from '$lib/stores/apikey.svelte';
	import Confirm from './Confirm.svelte';
	import Eye from './Eye.svelte';
	import Note from './Note.svelte';
	import Snippet from './Snippet.svelte';

	const keys = resource(() => auth.userId, myApiKeys);
	let name = $state('');
	let canWrite = $state(true);
	let busy = $state(false);
	let error = $state('');
	/** Shown once: only its hash is stored. */
	let made = $state<{ name: string; key: string } | null>(null);
	let deleting = $state<ApiKey | null>(null);

	async function create(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		error = '';
		try {
			const result = await createApiKey(name.trim() || 'My key', canWrite);
			if (!result.ok) throw new Error(result.message);
			made = { name: result.name, key: result.key };
			apiKey.value = result.key;
			name = '';
			keys.reload();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	async function remove() {
		const gone = deleting!;
		const result = await deleteApiKey(gone.id);
		if (!result.ok) throw new Error(result.message);
		if (made && made.key.endsWith(gone.hint)) made = null;
		if (apiKey.value.endsWith(gone.hint)) apiKey.value = '';
		deleting = null;
		keys.reload();
	}
</script>

<div class="panel">
	<form onsubmit={create}>
		<label class="label" for="key-name">New key</label>
		<div class="row">
			<input id="key-name" class="input" maxlength="60" autocomplete="off" placeholder="What will use it?" bind:value={name} />
			<button type="submit" class="btn btn--primary" disabled={busy}>{#if busy}<Eye open={1} from={0} mood="reading" size={16} />Making…{:else}<KeyRound size={15} />Create key{/if}</button>
		</div>
		<label class="may"><input type="checkbox" bind:checked={canWrite} /><span>It may change things, not only read them</span></label>
		<Note of={error} top="0.75rem" />
		{#if made}
			<div class="made" role="status" transition:unfold>
				<h3>Copy your key now</h3>
				<Note tone="warn" of="This is the only time it is shown. Treat it like a password." />
				<Snippet text={made.key} label="Copy the key" wrap />
			</div>
		{/if}
	</form>

	{#if keys.data?.length}
		<ul transition:unfold>
			{#each keys.data as key (key.id)}
				<li out:unfold>
					<div>
						<h3>{key.name}</h3>
						<p>
							<code>trt_…{key.hint}</code>
							{key.canWrite ? 'Reads and writes.' : 'Only reads.'}
							{key.lastUsedAt ? `Last used ${ago(key.lastUsedAt)}.` : `Made ${ago(key.createdAt)}, not used yet.`}
							{#if key.expiresAt}Until {longDate(key.expiresAt)}.{/if}
						</p>
					</div>
					<button type="button" class="btn btn--quiet" aria-label="Delete {key.name}" onclick={() => (deleting = key)}><Trash2 size={15} />Delete</button>
				</li>
			{/each}
		</ul>
	{:else if keys.error}<Note of={keys.error} />{/if}
	<div class="docs">
		<p>What a key can do, with examples to copy.</p>
		<a class="btn" {...apiDocs()}><BookOpenText size={15} />Read the documentation</a>
	</div>
</div>

{#if deleting}
	<Confirm title="Delete “{deleting.name}”?" body="Whatever uses this key stops working at once. You can always make another." action="Delete key" onconfirm={remove} onclose={() => (deleting = null)} />
{/if}

<style>
	.panel {
		border-radius: 1.5rem;
		background: var(--card);
		box-shadow: 0 0 0 1px var(--rule);
		padding-inline: clamp(1.125rem, 4vw, 1.625rem);
	}
	.panel > * {
		padding-block: 1.375rem;
	}
	.panel > * + * {
		border-top: 1px solid;
		border-image: var(--hair);
	}
	h3 {
		font: 520 0.9375rem/1.4 var(--ui);
		letter-spacing: -0.005em;
	}
	p {
		font-size: 0.875rem;
		color: var(--hint);
		text-wrap: pretty;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.may {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		width: fit-content;
		margin-top: 0.875rem;
		font-size: 0.875rem;
		color: var(--muted);
	}
	.made {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.5rem;
		margin-top: 1.25rem;
	}
	.docs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem 1rem;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-block: 0.5rem;
	}
	ul {
		padding-block: 0.875rem;
	}
	li > div {
		min-width: 0;
	}
	code {
		font: 0.8125rem var(--mono);
		color: var(--muted);
	}
</style>
