<script lang="ts">
	import 'katex/dist/katex.min.css';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Feather from '@lucide/svelte/icons/feather';
	import History from '@lucide/svelte/icons/history';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import { getVersion, listVersions } from '$lib/api/queries';
	import type { EssayVersion } from '$lib/api/schema';
	import { ago, count, shortDate } from '$lib/format';
	import { resource } from '$lib/resource.svelte';
	import { swap } from '$lib/motion';
	import LoadError from '../LoadError.svelte';
	import { alive } from '$lib/markdown/alive';
	import { theme } from '$lib/stores/theme.svelte';
	import Sheet from '../Sheet.svelte';
	import Skeleton from '../Skeleton.svelte';

	let { essayId, onrestore, onclose }: { essayId: string; onrestore: (title: string, content: string) => void; onclose: () => void } = $props();

	const versions = resource(
		() => essayId,
		() => listVersions(essayId)
	);
	let open = $state.raw<EssayVersion | null>(null);
	const text = resource(
		() => open?.id ?? null,
		async () => {
			const [version, { renderEssay }] = await Promise.all([getVersion(open!.id), import('$lib/markdown/render')]);
			if (!version) throw new Error('That version is no longer kept.');
			return { ...version, html: (await renderEssay(version.content)).html };
		}
	);
	/** Never the one that was open before. */
	const shown = $derived(text.data?.id === open?.id ? text.data : undefined);
</script>

<Sheet title={open ? `${shortDate(open.savedAt)}` : 'Earlier versions'} wide {onclose}>
	{#if open}
		<button type="button" class="back" onclick={() => (open = null)}><ArrowLeft size={15} />All versions</button>
		{#if shown}
			<article in:swap><h3>{shown.title || 'Untitled'}</h3><div class="prose" {@attach alive(theme.light ? 'light' : 'dark', shown.html)}>{@html shown.html}</div></article>
		{:else if text.error}<LoadError message={text.error} retry={() => text.reload()} />
		{:else}<Skeleton rows={3} />{/if}
	{:else if versions.data?.length}
		<ul class="rows" in:swap>
			{#each versions.data as version (version.id)}
				<li>
					<button type="button" onclick={() => (open = version)}>
						<i class="tile" data-hue={version.wasPublic ? 'lilac' : undefined}>{#if version.wasPublic}<Feather size={16} />{:else}<History size={16} />{/if}</i>
						<span><b>{version.title || 'Untitled'}</b><small>{count(version.wordCount, 'word')}{version.wasPublic ? ', was published' : ''}</small></span>
						<time datetime={version.savedAt}>{ago(version.savedAt)}</time>
					</button>
				</li>
			{/each}
		</ul>
	{:else if versions.data}<p class="none">Nothing earlier yet. While you write, a version is kept every ten minutes, and each time you change something published.</p>
	{:else if versions.error}<LoadError message={versions.error} retry={() => versions.reload()} />
	{:else}<Skeleton rows={3} />{/if}
	{#snippet footer()}
		{#if open}
			<button type="button" class="btn" onclick={onclose}>Cancel</button>
			<button type="button" class="btn btn--primary" disabled={!shown} onclick={() => (onrestore(shown!.title, shown!.content), onclose())}><Undo2 size={15} />Bring this back</button>
		{:else}<button type="button" class="btn" onclick={onclose}>Close</button>{/if}
	{/snippet}
</Sheet>

<style>
	li button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		width: 100%;
		padding-block: 0.75rem;
		text-align: left;
	}
	li span {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	li b {
		font: 400 1rem/1.35 var(--title);
	}
	li button:hover b {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	small,
	time {
		flex: none;
		font-size: 0.75rem;
		color: var(--hint);
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2.25rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	h3 {
		margin-block: 0.5rem 1.25rem;
		font: 400 1.75rem/1.15 var(--title);
	}
	.none {
		color: var(--muted);
	}
</style>
