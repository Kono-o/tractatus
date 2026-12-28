<script lang="ts">
	import type { Component } from 'svelte';
	import Copy from '@lucide/svelte/icons/copy';
	import Download from '@lucide/svelte/icons/download';
	import Link2 from '@lucide/svelte/icons/link-2';
	import Mail from '@lucide/svelte/icons/mail';
	import Share2 from '@lucide/svelte/icons/share-2';
	import { onMount, untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { APPS, type App } from '$lib/apps';
	import { card as fetched, cardAt } from '$lib/cards';
	import { base64, saveFile } from '$lib/download';
	import { STROKE } from '$lib/eye';
	import { isNativeApp } from '$lib/native';
	import { onPhone, sharing } from '$lib/native/sharing';
	import { refFromLink } from '$lib/refs';
	import type { Shared } from '$lib/share';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import Eye from './Eye.svelte';
	import SendTo from './SendTo.svelte';
	import Sheet from './Sheet.svelte';

	/** Sends a page to somebody: as a link through one of the apps they use, or as a picture of it. */
	let { url, title, card }: Shared = $props();

	const native = isNativeApp();
	const hand = matchMedia('(pointer: coarse)').matches;
	/** Known at once on a website. In the app the phone is asked what is on it, and what it said last time holds until then. */
	let able = $state.raw(native ? onPhone.last : { words: APPS.filter((app) => app.href && (app.id !== 'sms' || hand)).map((app) => app.id), pictures: [] as string[] });
	const apps = $derived(APPS.filter((app) => able?.words.includes(app.id) || able?.pictures.includes(app.id)));

	/** Nearly always it was fetched before anyone came here. */
	const had = untrack(() => cardAt(card));
	let drawn = $state.raw(had);
	const picture = $derived(drawn?.blob ?? null);
	let failed = $state(false);

	onMount(() => {
		if (native) void onPhone.ask().then((found) => (able = found));
		if (!had) fetched(card).then((found) => (drawn = found), () => (failed = true));
	});

	const close = () => (dialogs.share = null);
	const bytes = async (blob: Blob) => base64(new Uint8Array(await blob.arrayBuffer()));

	/** Every way out of here is the same: it is done and the panel goes, or it says why not. */
	async function run(work: () => Promise<unknown>, said?: () => void) {
		buzz('tap');
		try {
			await work();
			close();
			said?.();
		} catch (e) {
			// They looked at what the phone offers and left again.
			if (!(e instanceof DOMException && e.name === 'AbortError')) toasts.error(errorMessage(e));
		}
	}

	const copyLink = () => run(() => navigator.clipboard.writeText(url), () => toasts.copied('Link copied', 'link'));

	/** A place for pictures gets the picture, and the link is at hand to put on it. */
	const send = (app: App) =>
		able?.pictures.includes(app.id) && app.id === 'com.instagram.android' && picture
			? run(async () => {
					await navigator.clipboard.writeText(url).catch(() => {});
					await (await sharing()).it.send({ app: app.id, picture: await bytes(picture!) });
				}, () => toasts.show('The link is copied, to go with it', { mark: 'link' }))
			: run(async () => (await sharing()).it.send({ app: app.id, title, text: `${title}\n${url}` }));

	const via = () => run(async () => (native ? (await sharing()).it.send({ title, text: `${title}\n${url}` }) : navigator.share({ title, url })));

	const copyPicture = () =>
		run(async () => {
			if (native) return (await sharing()).it.copy({ picture: await bytes(picture!) });
			// Clipboards take no JPEG. A promise, because Safari wants to be asked while the finger is still there.
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': png(picture!) })]);
		}, () => toasts.copied('Picture copied'));

	async function png(blob: Blob): Promise<Blob> {
		const bitmap = await createImageBitmap(blob);
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
		return canvas.convertToBlob();
	}

	const save = () =>
		run(async () => {
			const { fileName } = await import('$lib/editor/files');
			await saveFile(fileName(title).replace(/\.md$/, '.jpg'), new Uint8Array(await picture!.arrayBuffer()), 'image/jpeg');
		});
</script>

{#snippet act(Icon: Component, label: string, run: () => void, needs = true)}
	<li><button type="button" disabled={!needs} onclick={run}><i><Icon size={21} strokeWidth={1.75} /></i>{label}</button></li>
{/snippet}

<Sheet title="Share" onclose={close}>
	<div class="card">
		{#if !had}
			<!-- Laid out as the picture will be, which then only has to fill it in. -->
			<div class="meanwhile">
				<span><Eye open={0} size={15} stroke={STROKE} />Tractatus</span>
				<div class={{ skeleton: !failed }}><Eye open={failed ? 0 : 1} from={0} mood={failed ? 'still' : 'reading'} size={40} /></div>
				<b>{title}</b>
			</div>
		{/if}
		{#if drawn}<img src={drawn.src} alt="A picture of “{title}”" decoding="sync" in:fade={{ duration: had ? 0 : 320 }} />{/if}
	</div>

	{#if auth.signedIn}<div class="here"><SendTo what={() => refFromLink(url)} ondone={close} /></div>{/if}

	{#if !able || apps.length}
		<ul class="apps" aria-label="Send with">
			{#each apps as app (app.id)}
				<li>
					{#if native}<button type="button" onclick={() => send(app)}><i style:background={app.back}><svg viewBox="0 0 24 24" width="24" height="24" fill={app.ink} aria-hidden="true"><path d={app.icon} /></svg></i>{app.name}</button>
					{:else}<a href={app.href!({ words: title, url })} target={app.id === 'sms' ? undefined : '_blank'} rel="noopener noreferrer" onclick={() => (buzz('tap'), setTimeout(close, 60))}><i style:background={app.back}><svg viewBox="0 0 24 24" width="24" height="24" fill={app.ink} aria-hidden="true"><path d={app.icon} /></svg></i>{app.name}</a>{/if}
				</li>
			{:else}
				{#each { length: 5 }}<li aria-hidden="true"><i class="skeleton"></i></li>{/each}
			{/each}
			{#if !native}<li><a href="mailto:?subject={encodeURIComponent(title)}&body={encodeURIComponent(url)}" onclick={() => setTimeout(close, 60)}><i><Mail size={21} strokeWidth={1.75} /></i>Email</a></li>{/if}
		</ul>
	{/if}

	<ul class="acts" aria-label="Or">
		{@render act(Link2, 'Copy link', copyLink)}
		{#if native || (hand && 'share' in navigator)}{@render act(Share2, 'Share via…', via)}{/if}
		{@render act(Copy, 'Copy image', copyPicture, Boolean(picture))}
		{@render act(Download, 'Save image', save, Boolean(picture))}
	</ul>
</Sheet>

<style>
	.card {
		position: relative;
		width: min(17rem, 42dvh);
		aspect-ratio: 1;
		margin: 0.25rem auto 1rem;
		overflow: hidden;
		border-radius: 1.5rem;
		background: #000;
		box-shadow: 0 0 0 1px var(--rule);
	}
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.meanwhile {
		display: grid;
		grid-template: auto 47% minmax(0, 1fr) / 100%;
		gap: 3%;
		height: 100%;
		padding: 4% 4.4%;
		color: #fff;
	}
	.meanwhile span {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		font: 400 0.75rem/1 var(--title);
	}
	.meanwhile div {
		display: grid;
		place-items: center;
		border-radius: 0.5rem;
		background-color: #17171b;
	}
	b {
		align-self: center;
		font: 400 1.25rem/1.15 var(--title);
		text-wrap: balance;
	}
	.here {
		margin-bottom: 0.25rem;
	}
	ul {
		display: flex;
		gap: 0.25rem;
		margin-inline: -1.5rem;
		padding: 0.5rem 1.125rem;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
	}
	li {
		flex: none;
		width: 4.75rem;
	}
	li > :is(a, button) {
		display: grid;
		justify-items: center;
		gap: 0.4375rem;
		width: 100%;
		font: 480 0.75rem/1.25 var(--ui);
		text-align: center;
		color: var(--muted);
		transition: color 0.2s, opacity 0.2s;
	}
	li > :disabled {
		opacity: 0.4;
	}
	i {
		display: grid;
		place-items: center;
		width: 3.25rem;
		height: 3.25rem;
		border-radius: 50%;
		background: var(--btn);
		color: var(--ink);
		transition: scale 0.35s var(--spring), background-color 0.2s;
	}
	i.skeleton {
		margin-inline: auto;
	}
	li > :active i {
		scale: 0.9;
	}
	@media (hover: hover) {
		li > :is(a, button):hover:not(:disabled) {
			color: var(--ink);
		}
		li > :is(a, button):hover:not(:disabled) i {
			scale: 1.07;
		}
	}
	@media (max-width: 639px) {
		ul {
			margin-inline: calc(-1 * var(--pad));
			padding-inline: calc(var(--pad) - 0.75rem);
		}
	}
	/* A mouse cannot push a row aside, so there they all have room. */
	@media (min-width: 640px) {
		ul {
			flex-wrap: wrap;
			row-gap: 0.875rem;
		}
	}
</style>
