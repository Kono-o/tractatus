<script lang="ts">
	import EssayCover from '$lib/components/EssayCover.svelte';
	import Menu from '$lib/components/Menu.svelte';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import Share2 from '@lucide/svelte/icons/share-2';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { deleteEssay, setEssayVisibility } from '$lib/api/mutations';
	import { myEssays } from '$lib/api/queries';
	import type { OwnEssayCard } from '$lib/api/schema';
	import { localCopies, unsentDrafts } from '$lib/editor/copies';
	import { count, shortDate } from '$lib/format';
	import { editHref, essayHref } from '$lib/links';
	import { turned } from '$lib/motion';
	import { appendPage } from '$lib/pagination';
	import { resource } from '$lib/resource.svelte';
	import { readyToShare, share, type Sharing } from '$lib/share';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Confirm from '$lib/components/Confirm.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import LoadMore from '$lib/components/LoadMore.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';

	const essays = resource(
		() => auth.username,
		() => myEssays(auth.username!),
		'essays/'
	);
	const TABS = ['all', 'drafts', 'published'] as const;
	let tab = $state<(typeof TABS)[number]>('all');
	let doomed = $state<{ id: string; title: string; isPublic: boolean; unsent: boolean } | null>(null);
	let unsentVersion = $state(0);

	const items = $derived(essays.data?.items ?? []);
	/** The same as on its own page, so that one picture does for both. */
	const sharing = (href: string, essay: OwnEssayCard): Sharing => [href, essay.title || 'Untitled', essay.rev, essay.cover];
	const shown = $derived(items.filter((e) => tab === 'all' || e.isPublic === (tab === 'published')));
	const unsent = $derived.by(() => {
		void unsentVersion;
		if (!auth.userId) return [];
		return unsentDrafts(auth.userId).filter((d) => !items.some((e) => e.id === d.id));
	});

	async function more() {
		const page = essays.data;
		if (!page?.nextCursor) return;
		const next = await myEssays(auth.username!, { cursor: page.nextCursor });
		if (essays.data === page) essays.data = appendPage(page, next);
	}

	function patch(id: string, change: Partial<OwnEssayCard> | null) {
		if (!essays.data) return;
		essays.data = { ...essays.data, items: items.flatMap((e) => (e.id !== id ? [e] : change ? [{ ...e, ...change }] : [])) };
		void auth.refreshProfile();
	}

	async function setPublic(essay: OwnEssayCard, isPublic: boolean) {
		const reader = auth.userId;
		try {
			const result = await setEssayVisibility(essay.id, isPublic);
			if (reader !== auth.userId) return;
			if (!result.ok) throw new Error(result.message);
			patch(essay.id, { isPublic: result.isPublic, slug: result.slug, publishedAt: result.publishedAt, rev: result.rev });
			toasts.show(isPublic ? 'Published' : 'Back in your drafts', { mark: isPublic ? 'published' : 'back', spark: isPublic ? 'ink' : undefined, action: { label: 'Undo', run: () => void setPublic({ ...essay, isPublic }, !isPublic) } });
		} catch (e) {
			toasts.error(errorMessage(e));
		}
	}

	async function remove() {
		const reader = auth.userId;
		if (!reader) return;
		const { id, unsent } = doomed!;
		if (!unsent) {
			const result = await deleteEssay(id);
			if (reader !== auth.userId) return;
			if (!result.ok && result.error !== 'not_found') throw new Error(result.message);
			patch(id, null);
		}
		localCopies(reader).clear(id);
		unsentVersion++;
	}
</script>

<Meta title="Your essays" description="Drafts and published essays." noindex />

<SignInGate title="Your essays" reason="Sign in to write. Drafts are private until you publish them.">
	<div class="shell library-page">
		<header class="pagehead">
			<div>
				<h1>Essays</h1>
				<p>{items.length ? `${count(items.length, 'essay')}${essays.data?.hasMore ? ' and more' : ''}` : 'Private until you publish'}</p>
			</div>
			<a class="btn" href="/write/new"><Plus size={16} />New essay</a>
		</header>
		<div class="tabs" role="tablist">
			{#each TABS as id (id)}
				<button type="button" role="tab" aria-selected={tab === id} onclick={() => (tab = id)}>{id[0].toUpperCase() + id.slice(1)}</button>
			{/each}
		</div>

		{#if essays.data || (unsent.length && tab !== 'published')}
			<div {@attach turned(() => TABS.indexOf(tab))}>
			<ul class="rows">
				{#if tab !== 'published'}
					{#each unsent as draft (draft.id)}
						<li>
							<div>
								<h2><a href="{editHref(draft.id)}?new">{draft.title || 'Untitled'}</a></h2>
								<p><b class="warn">Only on this device</b>{#if draft.at}{shortDate(new Date(draft.at).toISOString())}{/if}</p>
							</div>
							<div class="actions"><button type="button" class="iconbtn" aria-label="Delete {draft.title || 'Untitled'}" onclick={() => (doomed = { id: draft.id, title: draft.title, isPublic: false, unsent: true })}><Trash2 size={16} /></button></div>
						</li>
					{/each}
				{/if}
				{#each shown as essay (essay.id)}
					{const href = $derived(essayHref(auth.username ?? '', essay.slug))}
					<li>
						<div>
							<h2><a href={editHref(essay.id)}>{essay.title || 'Untitled'}</a></h2>
							{#if essay.excerpt}<p class="excerpt">{essay.excerpt}</p>{/if}
							<p><b class={{ live: essay.isPublic }}>{essay.isPublic ? 'Published' : 'Draft'}</b><span>{count(essay.wordCount, 'word')}</span><span>Edited {shortDate(essay.updatedAt)}</span></p>
						</div>
						{#if essay.cover}<span class="thumb"><EssayCover cover={essay.cover} sizes="6rem" /></span>{/if}
						<div class="actions">
							<Menu label="Actions for {essay.title || 'Untitled'}">
								{#if essay.isPublic}
									<a {href}><ExternalLink size={15} />View</a>
									<button type="button" onclick={() => share(...sharing(href, essay))} {@attach readyToShare(() => sharing(href, essay))}><Share2 size={15} />Share</button>
									<button type="button" onclick={() => setPublic(essay, false)}><EyeOff size={15} />Unpublish</button>
								{:else}
									<button type="button" onclick={() => setPublic(essay, true)}><Eye size={15} />Publish</button>
								{/if}
								<button type="button" class="danger" onclick={() => (doomed = { ...essay, unsent: false })}><Trash2 size={15} />Delete</button>
							</Menu>
						</div>
					</li>
				{/each}
			</ul>
			{#if essays.data && !shown.length && !essays.data.hasMore && (tab === 'published' || !unsent.length)}
				<Empty title={tab === 'published' ? 'Nothing published yet' : 'No drafts'} body="Everything starts as a draft only you can see." />
			{/if}
			</div>
		{/if}
		{#if essays.data}
			<LoadMore more={essays.data.hasMore && !!essays.data.nextCursor} load={more} />
		{:else if essays.error}
			<LoadError message={essays.error} retry={essays.reload} />
		{:else}
			<Skeleton rows={5} />
		{/if}
	</div>
</SignInGate>

{#if doomed}
	<Confirm
		title="Delete “{doomed.title || 'Untitled'}”?"
		body={doomed.isPublic ? 'It will disappear for everyone, and its link will stop working. This cannot be undone.' : 'This cannot be undone.'}
		action="Delete"
		onconfirm={remove}
		onclose={() => (doomed = null)}
	/>
{/if}

<style>
	li {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 1rem;
		align-items: center;
		padding-block: 0.8125rem;
	}
	li:has(.thumb) {
		grid-template-columns: minmax(0, 1fr) auto auto;
	}
	.thumb {
		width: 6rem;
		aspect-ratio: 3 / 2;
		border-radius: 0.75rem;
	}
	h2 {
		font-size: 1.3125rem;
		line-height: 1.18;
	}
	h2 a {
		background: linear-gradient(currentColor, currentColor) 0 100% / 0 1px no-repeat;
		transition: background-size 0.45s var(--ease);
	}
	li:hover h2 a {
		background-size: 100% 1px;
	}
	h2 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	p {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.75rem;
		margin-top: 0.3125rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.excerpt {
		display: block;
		margin-top: 0.125rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 400 1rem/1.5 var(--text);
		color: var(--muted);
	}
	b {
		padding: 0.125rem 0.5625rem;
		border-radius: 99px;
		background: var(--surf);
		font-weight: 520;
		color: var(--muted);
	}
	.live {
		background: var(--sage-tint);
		color: var(--sage);
	}
	.warn {
		background: var(--aqua-tint);
		color: var(--aqua);
	}
	.actions {
		position: relative;
		z-index: 1;
		display: flex;
	}
	@media (max-width: 599px) {
		li { gap: 0.625rem; }
		.thumb { width: 4rem; aspect-ratio: 1; }
	}
</style>
