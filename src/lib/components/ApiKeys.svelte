<script lang="ts">
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { createApiKey, deleteApiKey } from '$lib/api/mutations';
	import { myApiKeys } from '$lib/api/queries';
	import type { ApiKey } from '$lib/api/schema';
	import { ago, longDate } from '$lib/format';
	import { unfold } from '$lib/motion';
	import { resource } from '$lib/resource.svelte';
	import { apiKey } from '$lib/stores/apikey.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Confirm from './Confirm.svelte';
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
		toasts.show('Key deleted');
	}
</script>

<div class="panel">
	<form onsubmit={create}>
		<label class="label" for="key-name">New key</label>
		<div class="row">
			<input id="key-name" class="input" maxlength="60" autocomplete="off" placeholder="What will use it?" bind:value={name} />
			<button type="submit" class="btn btn--primary" disabled={busy}>{busy ? 'Making…' : 'Create key'}</button>
		</div>
		<label class="may"><input type="checkbox" bind:checked={canWrite} /><span>It may change things, not only read them</span></label>
		{#if error}<p class="alert" role="alert" transition:unfold>{error}</p>{/if}
		{#if made}
			<div class="made" role="status" transition:unfold>
				<h3>Copy your key now</h3>
				<p>This is the only time it is shown. Treat it like a password.</p>
				<Snippet text={made.key} label="Copy the key" wrap />
				<p><a class="link" href="/developers">See what it can do</a></p>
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
					<button type="button" class="btn btn--quiet" aria-label="Delete {key.name}" onclick={() => (deleting = key)}>Delete</button>
				</li>
			{/each}
		</ul>
	{:else if keys.error}<p>{keys.error}</p>{/if}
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
		border-top: 1px solid var(--rule);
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
	.alert {
		margin-top: 0.75rem;
		color: var(--danger);
	}
	.made {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.5rem;
		margin-top: 1.25rem;
	}
	.made .link {
		color: var(--ink);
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
