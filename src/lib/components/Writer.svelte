<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import { onMount } from 'svelte';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Check from '@lucide/svelte/icons/check';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import Code from '@lucide/svelte/icons/code';
	import Copy from '@lucide/svelte/icons/copy';
	import Download from '@lucide/svelte/icons/download';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import Feather from '@lucide/svelte/icons/feather';
	import FileInput from '@lucide/svelte/icons/file-input';
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import History from '@lucide/svelte/icons/history';
	import Keyboard from '@lucide/svelte/icons/keyboard';
	import Share2 from '@lucide/svelte/icons/share-2';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import Tag from '@lucide/svelte/icons/tag';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import { beforeNavigate, goto } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { deleteEssay, saveEssayAddress, saveEssayDetails } from '$lib/api/mutations';
	import { saveFile } from '$lib/download';
	import { fileName, fromFile } from '$lib/editor/files';
	import type { EssaySession } from '$lib/editor/session.svelte';
	import { count, readTime, shortDate } from '$lib/format';
	import { essayHref } from '$lib/links';
	import { readyToShare, share, type Sharing } from '$lib/share';
	import { count as countTime } from '$lib/stores/clock';
	import { light } from '$lib/stores/light.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { come, swap, unfold } from '$lib/motion';
	import Confirm from './Confirm.svelte';
	import EssayCover from './EssayCover.svelte';
	import Eye from './Eye.svelte';
	import Pane from './Pane.svelte';
	import CoverSheet from './editor/CoverSheet.svelte';
	import HelpSheet from './editor/HelpSheet.svelte';
	import PublishSheet from './editor/PublishSheet.svelte';
	import RawEditor from './editor/RawEditor.svelte';
	import VersionsSheet from './editor/VersionsSheet.svelte';
	import RichEditor, { type Heading } from './RichEditor.svelte';

	let { session }: { session: EssaySession } = $props();
	onMount(() => countTime('writing', () => ({})));

	let editor = $state<RichEditor>();
	let titleBox = $state<HTMLTextAreaElement>();
	let menu = $state<HTMLElement>();
	let confirming = $state<'delete' | 'unpublish' | null>(null);
	let publishing = $state(false);
	let words = $state(0);
	let selected = $state<number | null>(null);
	let outline = $state.raw<Heading[]>([]);
	let sheet = $state<'publish' | 'versions' | 'help' | null>(null);
	/** Writing the markdown itself instead of the page. */
	let raw = $state(false);
	/** The cover is being chosen; a string is the picture to begin with. */
	let covering = $state<string | true | null>(null);
	const pictures = $derived(covering ? [...new Set([...session.content.matchAll(/!\[[^\]]*\]\((https:\/\/[^)\s]+)/g)].map((m) => m[1]))].slice(0, 12) : []);
	let filePicker = $state<HTMLInputElement>();
	let deleted = false;
	const owner = auth.userId;

	const sharing = (href: string): Sharing => [href, session.title || 'Untitled', session.savedAt, session.cover];
	const href = $derived(auth.username && session.slug ? essayHref(auth.username, session.slug) : null);
	const status = $derived.by(() => {
		switch (session.status) {
			case 'saving':
				return 'Saving…';
			case 'offline':
				return session.backedUp ? 'Kept on this device' : 'Offline. Not saved';
			case 'error':
				return session.backedUp ? 'Kept on this device' : 'Not saved';
			case 'conflict':
				return 'Changed elsewhere';
			case 'dirty':
				return session.isPublic ? 'Not updated yet' : 'Editing';
			default:
				return !session.exists ? 'New draft' : session.isPublic ? 'Published' : 'Saved';
		}
	});

	/** The same, as a picture. */
	const Sign = $derived({ offline: WifiOff, error: CircleAlert, conflict: TriangleAlert, dirty: PenLine }[session.status as string] ?? Check);

	async function save(options: { isPublic?: boolean } = {}): Promise<boolean> {
		editor?.flush();
		return session.save(options);
	}

	/** Publish, or push changes to an essay that is already out. */
	async function publish() {
		if (publishing || session.missingRev !== null) return;
		editor?.flush();
		if (!session.title.trim()) {
			toasts.error('Give it a title first.');
			titleBox?.focus();
			return;
		}
		if (!session.isPublic) return void (sheet = 'publish');
		publishing = true;
		const done = await save({ isPublic: true });
		publishing = false;
		if (!done) return void (session.message && !session.conflict && toasts.error(session.message));
		announce('Updated');
	}

	function announce(news: string, first = false) {
		light.swell();
		void auth.refreshProfile();
		toasts.show(news, { mark: first ? 'published' : 'pen', spark: first ? 'ink' : undefined, action: href ? { label: 'View', run: () => void goto(href) } : undefined });
	}

	/** Tags belong to a saved essay, so a first publish saves, describes, and only then goes out. */
	async function present(tags: string[], summary: string, address: string) {
		const failed = () => new Error(session.conflict ? 'This essay was changed somewhere else. Close this and choose a version first.' : (session.message ?? 'It could not be saved. Try again.'));
		const first = !session.isPublic;
		if (first && !session.publicationUnknown && !(await save())) throw failed();
		if (tags.join() !== session.tags.join() || summary !== session.summary) {
			const result = await saveEssayDetails(session.id, tags, summary);
			if (!result.ok) throw new Error(result.message);
			session.tags = result.tags;
			session.summary = result.summary;
		}
		if (address && address !== session.slug) {
			const result = await saveEssayAddress(session.id, address);
			if (!result.ok) throw new Error(result.message);
			session.slug = result.slug;
		}
		if (first && !(await save({ isPublic: true }))) throw failed();
		announce(first ? 'Published' : 'Saved', first);
	}

	function chooseCover(first: string | true = true) {
		editor?.flush();
		covering = first;
	}
	function removeCover() {
		const before = session.cover;
		session.setCover(null).then(
			() => toasts.show('Cover removed', { mark: 'gone', action: { label: 'Undo', run: () => void session.setCover(before).catch((e) => toasts.error(errorMessage(e))) } }),
			(e) => toasts.error(errorMessage(e))
		);
	}

	function restore(title: string, content: string) {
		const before = { title: session.title, content: session.content };
		session.replace({ title, content });
		toasts.show(session.isPublic ? 'Brought back. Press Update to publish it' : 'Brought back', { mark: 'back', action: { label: 'Undo', run: () => session.replace(before) } });
	}

	async function importFile(file: File | undefined) {
		if (!file) return;
		if (file.size > 1_000_000) return void toasts.error('That file is too large for one essay.');
		let text: string;
		try {
			text = await file.text();
		} catch {
			return void toasts.error('This file could not be read.');
		}
		if (deleted || !desk?.isConnected || owner !== auth.userId) return;
		const { title, content } = fromFile(text);
		if (content.includes('\0')) return void toasts.error('That does not look like a text file.');
		editor?.flush();
		const wasEmpty = !session.content.trim();
		if (wasEmpty || raw || !editor) session.replace({ title: session.title.trim() ? session.title : title, content: wasEmpty ? content : `${session.content.trimEnd()}\n\n${content}` });
		else editor.insertMarkdown(content);
	}

	const asMarkdown = () => (editor?.flush(), `${session.title.trim() ? `# ${session.title.trim()}\n\n` : ''}${session.content.trim()}\n`);
	const download = () => saveFile(fileName(session.title), asMarkdown(), 'text/markdown').catch(() => toasts.error('It could not be saved to this device.'));
	const copy = () => copyText(asMarkdown()).then(() => toasts.copied('Copied as markdown'), () => toasts.error('Your browser did not allow copying.'));

	function toggleRaw() {
		editor?.flush();
		raw = !raw;
		if (raw) [outline, selected] = [[], null];
	}
	$effect(() => {
		if (raw) words = session.content.match(/\S+/g)?.length ?? 0;
	});

	async function unpublish() {
		if (!(await save({ isPublic: false }))) throw new Error(session.message ?? 'It could not be unpublished. Try again.');
		void auth.refreshProfile();
		toasts.show('Back in your drafts', { mark: 'back' });
	}

	async function remove() {
		await session.remove(async (id) => {
			if (!owner || owner !== auth.userId) throw new Error('Sign back in to delete this essay.');
			const result = await deleteEssay(id);
			if (!result.ok && result.error !== 'not_found') throw new Error(result.message);
		});
		deleted = true;
		if (owner !== auth.userId || !desk?.isConnected) return;
		void auth.refreshProfile();
		await goto('/write', { replaceState: true });
	}

	function onkeydown(event: KeyboardEvent) {
		if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			// Saving something readers can see is a decision, so it keeps its own button.
			if (session.isPublic) void publish();
			else void save();
		} else if ((event.ctrlKey || event.metaKey) && event.key === '/') {
			event.preventDefault();
			sheet = 'help';
		}
	}

	beforeNavigate(({ willUnload }) => {
		if (deleted || willUnload) return;
		editor?.flush();
		if (session.isPublic && session.dirty) toasts.show('Your changes are kept on this device until you press Update', { mark: 'kept' });
	});

	let desk: HTMLElement;
	onMount(() => {
		// The bar at the top is there at once, and the page is laid out under it.
		come(desk, { y: 24, gap: 45, duration: 520 });
		if (!session.title && !session.content) titleBox?.focus();
		// A device-only draft can be opened again after the connection returns.
		// It should reach the server even if the writer makes no further edits.
		if (!session.exists && session.dirty) void session.save();
		return () => {
			if (deleted) return;
			editor?.flush();
			void session.close();
		};
	});

	function ononline() {
		if (!deleted && owner === auth.userId && session.status === 'offline' && !session.isPublic && !session.publicationUnknown) void save();
	}

	function onvisibilitychange() {
		// A phone may never come back to this tab.
		if (document.visibilityState !== 'hidden' || deleted) return;
		editor?.flush();
		if (!session.isPublic && session.dirty) void session.save();
	}
	function onbeforeunload(event: BeforeUnloadEvent) {
		if (deleted) return;
		editor?.flush();
		if (session.dirty && !session.backedUp) event.preventDefault();
	}
</script>

<svelte:window {onkeydown} {onbeforeunload} {ononline} />
<svelte:document {onvisibilitychange} />

<div class="writer" bind:this={desk}>
	<header>
		<Pane />
		<a class="iconbtn" href="/write" aria-label="Back to your essays"><ArrowLeft size={19} /></a>
		<span class={['status', { bad: ['error', 'offline', 'conflict'].includes(session.status) }]} role="status" title={session.message ?? undefined}>{#key status}<span in:swap={{ duration: 220, y: 5 }}>{#if session.status === 'saving'}<Eye open={1} mood="reading" size={15} />{:else if session.exists || session.status !== 'saved'}<Sign size={14} strokeWidth={2.25} />{/if}<b>{status}</b></span>{/key}</span>
		<span class="words">{#if selected}{selected.toLocaleString('en')} of {count(words, 'word')}{:else}{count(words, 'word')}, {readTime(words)}{/if}</span>
		{#if session.isPublic}
			<button type="button" class="btn btn--primary" disabled={publishing || !session.dirty || !!session.conflict} onclick={publish}>
				{#if publishing}<Eye open={1} from={0} mood="reading" size={16} />{/if}Update
			</button>
		{:else}
			<button type="button" class="btn btn--primary" disabled={publishing || session.empty || !!session.conflict || session.missingRev !== null} onclick={publish}>
				{#if publishing}<Eye open={1} from={0} mood="reading" size={16} />{:else}<Feather size={15} />{/if}Publish
			</button>
		{/if}
		<button type="button" class="iconbtn" popovertarget="writer-menu" aria-label="More"><Ellipsis size={19} /></button>
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="action-menu" id="writer-menu" popover bind:this={menu} onclick={() => menu?.hidePopover?.()}>
			{#if session.isPublic && href}
				<a {href}><ExternalLink size={17} />View</a>
				<button type="button" onclick={() => share(...sharing(href))} {@attach readyToShare(() => sharing(href))}><Share2 size={17} />Share</button>
				<button type="button" onclick={() => (confirming = 'unpublish')}><EyeOff size={17} />Unpublish</button>
			{/if}
			{#if session.isPublic}<button type="button" onclick={() => (sheet = 'publish')}><Tag size={17} />How it is shown</button>{/if}
			{#if session.exists}<button type="button" onclick={() => (sheet = 'versions')}><History size={17} />Earlier versions</button>{/if}
			<button type="button" onclick={toggleRaw}><Code size={17} />{raw ? 'Back to the page' : 'Edit as markdown'}</button>
			<button type="button" onclick={() => filePicker?.click()}><FileInput size={17} />Import a file</button>
			<button type="button" onclick={copy}><Copy size={17} />Copy as markdown</button>
			<button type="button" onclick={download}><Download size={17} />Download</button>
			<button type="button" onclick={() => (sheet = 'help')}><Keyboard size={17} />Shortcuts</button>
			<button type="button" class="danger" onclick={() => (confirming = 'delete')}><Trash2 size={17} />Delete</button>
			<small>{count(words, 'word')}, {readTime(words)}</small>
			{#if session.savedAt}<small>{session.isPublic ? `Published ${shortDate(session.publishedAt)}, updated` : 'Saved'} {shortDate(session.savedAt)}</small>{/if}
		</div>
	</header>

	{#if session.missingRev !== null}
		<div class="notice" role="alert" transition:unfold>
			<i><CircleAlert size={18} /></i>
			<p>The original essay is gone. Your changes are still on this device.</p>
			<div><button type="button" class="btn" disabled={session.empty} onclick={() => session.restoreDraft()}>Restore as draft</button></div>
		</div>
	{:else if session.conflict}
		<div class="notice" role="alert" transition:unfold>
			<i><TriangleAlert size={18} /></i>
			<p><b>This essay was changed somewhere else.</b> The other version is “{session.conflict.serverTitle || 'Untitled'}”, saved {shortDate(session.conflict.serverUpdatedAt)}. Keep one.</p>
			<div>
				<button type="button" class="btn" onclick={() => session.resolve('theirs')}>Use the other version</button>
				<button type="button" class="btn" onclick={() => session.resolve('mine')}>{session.isPublic ? 'Keep and publish this one' : 'Keep this one'}</button>
			</div>
		</div>
	{:else if session.recovered}
		<div class="notice kept" role="status" transition:unfold>
			<i><History size={18} /></i>
			{#if session.dirty}
				<p>These are unsaved changes from this device.</p>
				<div>
					<button type="button" class="btn" onclick={() => session.settleRecovered('server')}>Discard them</button>
					<button type="button" class="btn" onclick={() => (session.recovered = null)}>Keep</button>
				</div>
			{:else}
				<p>This device has different unsaved changes, made before the last save elsewhere.</p>
				<div>
					<button type="button" class="btn" onclick={() => session.settleRecovered('server')}>Discard them</button>
					<button type="button" class="btn" onclick={() => session.settleRecovered('device')}>Use them</button>
				</div>
			{/if}
		</div>
	{:else if session.publicationUnknown}
		<div class="notice" role="alert" transition:unfold>
			<i><CircleAlert size={18} /></i>
			<p>Publication couldn’t be confirmed. Autosave is paused. Reopen the essay to check, or press Publish to send the current version.</p>
		</div>
	{:else if session.status === 'error' && session.message}
		<div class="notice" role="alert" transition:unfold>
			<i><CircleAlert size={18} /></i>
			<p>{session.message}</p>
			<div><button type="button" class="btn" onclick={() => (session.isPublic ? publish() : save())}>Try again</button></div>
		</div>
	{/if}

	{#if outline.length > 1}
		<nav class="outline" aria-label="Outline">
			<ol>{#each outline as { text, level, pos } (pos)}<li style:padding-left="{(level - 2) * 0.75}rem"><button type="button" onclick={() => editor?.goTo(pos)}>{text}</button></li>{/each}</ol>
		</nav>
	{/if}

	{#if raw}
		<div class="raw">
			{@render titleField()}
			<RawEditor value={session.content} onchange={(content) => session.edit({ content })} />
		</div>
	{:else}
		<RichEditor
			bind:this={editor}
			content={session.content}
			version={session.contentVersion}
			onchange={(content) => session.edit({ content })}
			onwords={(all, some) => ([words, selected] = [all, some])}
			onoutline={(headings) => (outline = headings)}
			onfile={importFile}
			oncover={chooseCover}
			children={titleField}
		/>
	{/if}
</div>

<input bind:this={filePicker} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden onchange={(e) => (void importFile(e.currentTarget.files?.[0]), (e.currentTarget.value = ''))} />

{#snippet titleField()}
	{#if session.cover}
		<figure class="cover" in:swap={{ duration: 300, y: 8 }}>
			<EssayCover cover={session.cover} sizes="(min-width: 46rem) 42rem, 100vw" eager />
			<figcaption>
				<button type="button" onclick={() => chooseCover()}>Change</button>
				<button type="button" onclick={removeCover}>Remove</button>
			</figcaption>
		</figure>
	{:else}
		<button type="button" class="add-cover" onclick={() => chooseCover()}><ImagePlus size={16} strokeWidth={1.75} />Add a cover</button>
	{/if}
	<textarea
		class="title"
		bind:this={titleBox}
		value={session.title}
		rows="1"
		maxlength="200"
		placeholder="Title"
		aria-label="Title"
		oninput={(e) => {
			const title = e.currentTarget.value.replace(/\s*\n\s*/g, ' ');
			if (title !== e.currentTarget.value) e.currentTarget.value = title;
			session.edit({ title });
		}}
		onkeydown={(e) => {
			if (e.key === 'Enter' && !e.isComposing) {
				e.preventDefault();
				editor?.focus();
			}
		}}
	></textarea>
{/snippet}

{#if sheet === 'publish'}<PublishSheet {session} {words} oncover={() => chooseCover()} onsubmit={present} onclose={() => (sheet = null)} />
{:else if sheet === 'versions'}<VersionsSheet essayId={session.id} onrestore={restore} onclose={() => (sheet = null)} />
{:else if sheet === 'help'}<HelpSheet onclose={() => (sheet = null)} />{/if}
{#if covering}{#key covering}<CoverSheet {pictures} start={covering === true ? null : covering} onsave={(cover) => session.setCover(cover)} onclose={() => (covering = null)} />{/key}{/if}


{#if confirming === 'delete'}
	<Confirm title="Delete this essay?" body={session.isPublic ? 'It will disappear for everyone, and its link will stop working. This cannot be undone.' : 'This cannot be undone.'} action="Delete" onconfirm={remove} onclose={() => (confirming = null)} />
{:else if confirming === 'unpublish'}
	<Confirm title="Unpublish?" body="Only you will be able to see it. The link will stop working until you publish again." action="Unpublish" icon={EyeOff} onconfirm={unpublish} onclose={() => (confirming = null)} />
{/if}

<style>
	header {
		position: sticky;
		top: 0;
		z-index: 12;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		height: calc(var(--header-h) + var(--safe-top));
		padding: var(--safe-top) 0.75rem 0;
	}
	header .btn {
		min-height: 2.375rem;
	}
	@media (min-width: 900px) {
		/* One pane for the bar and the tools under it. */
		.writer:has(:global(.dock)) header {
			--reach: 3.25rem;
		}
	}
	.status {
		min-width: 0;
		margin-right: auto;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.status b {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: inherit;
	}
	.bad {
		color: var(--danger);
	}
	.status > span {
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}
	.status > span > :global(svg) {
		flex: none;
	}
	.words {
		display: none;
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
		color: var(--hint);
	}
	[popover] {
		top: var(--menu-top);
		right: 0.75rem;
		width: min(17rem, calc(100vw - 1.5rem));
	}
	[popover] small {
		display: block;
		padding: 0.625rem 0.75rem 0.25rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.notice {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem 1.5rem;
		max-width: 46rem;
		margin: 0.75rem auto 0;
		padding: 0.875rem 1.125rem;
		border-radius: 1.25rem;
		background: var(--tint);
		font-size: 0.875rem;
		color: var(--ink);
		--hue: var(--indigo);
		--tint: var(--indigo-tint);
	}
	.kept {
		--hue: var(--aqua);
		--tint: var(--aqua-tint);
	}
	.notice i {
		align-self: start;
		color: var(--hue);
	}
	.notice p {
		flex: 1 1 14rem;
	}
	.notice div {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.outline {
		display: none;
	}
	.raw {
		max-width: calc(42rem + 2 * var(--pad));
		margin-inline: auto;
		padding: 1.5rem var(--pad) 6rem;
	}
	.cover {
		position: relative;
		aspect-ratio: 2;
		margin-bottom: 2rem;
		border-radius: 1.25rem;
	}
	.cover figcaption {
		position: absolute;
		right: 0.75rem;
		bottom: 0.75rem;
		display: flex;
		gap: 0.375rem;
		transition: opacity 0.25s;
	}
	.cover button {
		min-height: 2.25rem;
		padding-inline: 0.9375rem;
		border-radius: 99px;
		background: #101012;
		font: 520 0.8125rem/1 var(--ui);
		color: #fff;
		transition: background-color 0.2s;
	}
	.cover button:hover {
		background: #2a2a2f;
	}
	@media (hover: hover) {
		.cover:not(:hover, :focus-within) figcaption {
			opacity: 0;
		}
	}
	@media (pointer: coarse) {
		.cover button { min-height: 2.75rem; }
	}
	.add-cover {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.5rem;
		margin: 0 0 0.75rem -0.75rem;
		padding-inline: 0.75rem;
		border-radius: 99px;
		font: 480 0.875rem/1 var(--ui);
		color: var(--hint);
		transition: background-color 0.2s, color 0.2s;
	}
	.add-cover:hover {
		background: var(--surf);
		color: var(--ink);
	}
	.title {
		display: block;
		width: 100%;
		margin-bottom: 1.5rem;
		field-sizing: content;
		resize: none;
		overflow: hidden;
		outline: none;
		font: 370 clamp(2.375rem, 1.6rem + 3vw, 3.75rem) / 1.04 var(--title) !important;
		letter-spacing: -0.032em;
	}
	.title::placeholder {
		color: var(--feed-rule);
	}
	@media (min-width: 900px) {
		header {
			padding-inline: 1.5rem;
			gap: 0.75rem;
		}
		[popover] {
			right: 1.5rem;
		}
		.words {
			display: block;
		}
	}
	@media (min-width: 1280px) {
		.outline {
			display: block;
			position: fixed;
			top: calc(var(--header-h) + 6rem);
			left: 1.5rem;
			width: calc(50vw - 26rem);
			max-width: 13rem;
			max-height: calc(100dvh - var(--header-h) - 9rem);
			overflow-y: auto;
			scrollbar-width: none;
		}
		.outline button {
			padding-block: 0.25rem;
			font-size: 0.8125rem;
			line-height: 1.4;
			text-align: left;
			color: var(--hint);
			transition: color 0.2s;
		}
		.outline button:hover {
			color: var(--ink);
		}
	}
</style>
