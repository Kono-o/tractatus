<script lang="ts">
	import BookOpenText from '@lucide/svelte/icons/book-open-text';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import FileUp from '@lucide/svelte/icons/file-up';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import PackageOpen from '@lucide/svelte/icons/package-open';
	import Plus from '@lucide/svelte/icons/plus';
	import Sheet from '@lucide/svelte/icons/sheet';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { flip } from 'svelte/animate';
	import { auth } from '$lib/api/auth.svelte';
	import { deleteApiKey } from '$lib/api/mutations';
	import { myApiKeys } from '$lib/api/queries';
	import type { ApiKey } from '$lib/api/schema';
	import { longDate, since } from '$lib/format';
	import { unfold } from '$lib/motion';
	import { resource } from '$lib/resource.svelte';
	import { apiDocs } from '$lib/site';
	import { apiKey } from '$lib/stores/apikey.svelte';
	import Confirm from '$lib/components/Confirm.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import NewKey from '$lib/components/NewKey.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';

	const MAX = 20;
	const SOON = 14 * 86_400_000;
	const IDEAS = [
		{ icon: Sheet, hue: 'sage', name: 'Your diary in a spreadsheet', about: 'It keeps itself up to date', at: '/examples#spreadsheet' },
		{ icon: FileUp, hue: 'lilac', name: 'Publish a markdown file', about: 'From Obsidian, Hugo or a folder', at: '/examples#markdown' },
		{ icon: PackageOpen, hue: 'aqua', name: 'A backup every night', about: 'One line in your crontab', at: '/examples#backup' }
	];

	const keys = resource(() => auth.userId, myApiKeys, 'keys/');
	const full = $derived((keys.data?.length ?? 0) >= MAX);
	let making = $state<string | null>(null);
	let deleting = $state<ApiKey | null>(null);

	$effect(() => {
		void auth.userId;
		making = null;
		deleting = null;
	});

	/** What there is to say about its end, and whether that is urgent. */
	function end({ expiresAt }: ApiKey): { words: string; state: '' | 'soon' | 'over' } | null {
		if (!expiresAt) return null;
		const left = Date.parse(expiresAt) - Date.now();
		if (left <= 0) return { words: `Ended on ${longDate(expiresAt)}`, state: 'over' };
		return { words: `Works until ${longDate(expiresAt)}`, state: left < SOON ? 'soon' : '' };
	}

	async function remove() {
		const owner = auth.userId;
		if (!owner || !deleting) return;
		const gone = deleting;
		const result = await deleteApiKey(gone.id);
		if (owner !== auth.userId) return;
		if (!result.ok) throw new Error(result.message);
		if (apiKey.value.endsWith(gone.hint)) apiKey.value = '';
		keys.data = keys.data?.filter((key) => key.id !== gone.id);
	}
</script>

<Meta title="API keys" description="Keys that let your own scripts and apps in." noindex />

<SignInGate title="API keys" reason="Sign in to make keys for your scripts and apps.">
	<div class="shell shell--narrow">
		<header class="pagehead">
			<div>
				<h1>API keys</h1>
				<p>{full ? `You have ${MAX}, which is as many as fit. Delete one to make another.` : 'They let your own scripts, sheets and apps in.'}</p>
			</div>
			{#if keys.data?.length}<button type="button" class="btn btn--primary" disabled={full} onclick={() => (making = auth.userId)}><Plus size={16} />New key</button>{/if}
		</header>

		{#if keys.data?.length}
			<ul class="keys">
				{#each keys.data as key (key.id)}
					{const last = $derived(end(key))}
					<li class={{ over: last?.state === 'over' }} data-hue={key.canWrite ? 'lilac' : 'sky'} animate:flip={{ duration: 300 }} transition:unfold>
						<div class="key">
							<span class="tile" aria-hidden="true"><KeyRound size={18} /></span>
							<div>
								<h2>{key.name}</h2>
								<p><code>trt_…{key.hint}</code><span>{key.canWrite ? 'Reads and changes' : 'Only reads'}</span></p>
								<p>
									<span>{key.lastUsedAt ? `Last used ${since(key.lastUsedAt)}` : `Made ${since(key.createdAt)}, not used yet`}</span>
									{#if last}<span class={last.state}>{last.words}</span>{/if}
								</p>
							</div>
							<button type="button" class="iconbtn" aria-label="Delete {key.name}" title="Delete" onclick={() => (deleting = key)}><Trash2 size={17} /></button>
						</div>
					</li>
				{/each}
			</ul>
		{:else if keys.data}
			<Empty title="No keys yet" body="Make one for each script or app that should reach your diary, shelf, essays and lists.">
				<button type="button" class="btn btn--primary" onclick={() => (making = auth.userId)}><Plus size={16} />New key</button>
			</Empty>
		{:else if keys.error}<LoadError message={keys.error} retry={keys.reload} />
		{:else}<Skeleton rows={3} kind="people" />{/if}

		{#if keys.data}
			<section>
				<h2 class="section-title">What to do with one</h2>
				<ul class="ideas">
					{#each IDEAS as { icon: Icon, hue, name, about, at } (at)}
						<li><a {...apiDocs(at)} data-hue={hue}><span class="tile" aria-hidden="true"><Icon size={18} /></span><span><b>{name}</b><small>{about}</small></span><ChevronRight size={17} /></a></li>
					{/each}
				</ul>
				<a class="btn" {...apiDocs()}><BookOpenText size={15} />Read the documentation</a>
			</section>
		{/if}
	</div>

	{#if making && making === auth.userId}<NewKey onmade={keys.reload} onclose={() => (making = null)} />{/if}
	{#if deleting}
		<Confirm title="Delete “{deleting.name}”?" body="Whatever uses this key stops working at once. You can always make another." action="Delete key" onconfirm={remove} onclose={() => (deleting = null)} />
	{/if}
</SignInGate>

<style>
	.pagehead {
		flex-wrap: nowrap;
		align-items: center;
	}
	/* The gap belongs to the row, so that a key that goes takes it along. */
	.keys li {
		padding-bottom: 0.5rem;
	}
	.key {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.75rem;
		padding: 0.875rem 0.5rem 0.875rem 0.875rem;
		border-radius: 1.25rem;
		background: var(--surf);
	}
	.key .tile {
		width: 2.625rem;
		height: 2.625rem;
		border-radius: 0.875rem;
	}
	.keys h2 {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 520 0.9375rem/1.4 var(--ui);
		letter-spacing: -0.005em;
	}
	.keys p {
		display: flex;
		flex-wrap: wrap;
		column-gap: 0.5rem;
		font-size: 0.8125rem;
		line-height: 1.5;
		color: var(--hint);
	}
	code {
		font: 0.75rem/1.625 var(--mono);
		color: var(--muted);
	}
	.soon {
		color: var(--indigo);
	}
	span.over {
		color: var(--danger);
	}
	li.over :is(.tile, h2) {
		opacity: 0.55;
	}
	section {
		padding-block: 2rem 1rem;
	}
	.ideas {
		display: grid;
		margin: 0 -0.75rem 0.875rem;
	}
	.ideas a {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.875rem;
		padding: 0.5rem 0.75rem;
		border-radius: 1rem;
		transition: background-color 0.2s;
	}
	.ideas a:active {
		background: var(--surf);
	}
	.ideas a > :global(svg) {
		color: var(--hint);
		transition: translate 0.3s var(--ease);
	}
	@media (hover: hover) {
		.ideas a:hover {
			background: var(--surf);
		}
		.ideas a:hover > :global(svg) {
			translate: 3px 0;
		}
	}
	.ideas :is(b, small) {
		display: block;
	}
	b {
		font: 480 0.9375rem/1.4 var(--ui);
	}
	small {
		font-size: 0.8125rem;
		line-height: 1.4;
		color: var(--hint);
	}
</style>
