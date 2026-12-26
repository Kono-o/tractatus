<script lang="ts">
	import type { Component } from 'svelte';
	import Copy from '@lucide/svelte/icons/copy';
	import Download from '@lucide/svelte/icons/download';
	import Link2 from '@lucide/svelte/icons/link-2';
	import Mail from '@lucide/svelte/icons/mail';
	import Share2 from '@lucide/svelte/icons/share-2';
	import { onMount } from 'svelte';
	import { errorMessage } from '$lib/api/errors';
	import { APPS, type App } from '$lib/apps';
	import { base64, saveFile } from '$lib/download';
	import { focus } from '$lib/motion';
	import { isNativeApp } from '$lib/native';
	import { sharing } from '$lib/native/sharing';
	import type { Shared } from '$lib/share';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import Eye from './Eye.svelte';
	import Sheet from './Sheet.svelte';

	/** Sends a page to somebody: as a link through one of the apps they use, or as a picture of it. */
	let { url, title, card }: Shared = $props();

	const native = isNativeApp();
	const hand = matchMedia('(pointer: coarse)').matches;
	/** Known at once on a website. In the app the phone is asked what is on it. */
	let able = $state.raw(native ? null : { words: APPS.filter((app) => app.href && (app.id !== 'sms' || hand)).map((app) => app.id), pictures: [] as string[] });
	const apps = $derived(APPS.filter((app) => able?.words.includes(app.id) || able?.pictures.includes(app.id)));

	let picture = $state.raw<Blob | null>(null);
	let shown = $state('');
	let failed = $state(false);

	onMount(() => {
		if (native) void sharing().then(({ it }) => it.apps({ among: APPS.map((app) => app.id) })).then((found) => (able = found), () => (able = { words: [], pictures: [] }));
		const stop = new AbortController();
		fetch(card, { signal: stop.signal })
			.then((response) => (response.ok ? response.blob() : Promise.reject()))
			.then((blob) => ((picture = blob), (shown = URL.createObjectURL(blob))))
			.catch(() => (failed = !stop.signal.aborted));
		return () => (stop.abort(), URL.revokeObjectURL(shown));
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
		{#if shown}<img src={shown} alt="A picture of “{title}”" in:focus />
		{:else}
			<div class="meanwhile"><Eye open={failed ? 0 : 1} from={0} mood={failed ? 'still' : 'reading'} size={44} />{#if failed}<b>{title}</b>{/if}</div>
		{/if}
	</div>

	{#if !able || apps.length}
		<ul class="apps" aria-label="Send with">
			{#each apps as app, i (app.id)}
				<li style:--i={i}>
					{#if native}<button type="button" onclick={() => send(app)}><i style:background={app.back}><svg viewBox="0 0 24 24" width="24" height="24" fill={app.ink} aria-hidden="true"><path d={app.icon} /></svg></i>{app.name}</button>
					{:else}<a href={app.href!({ words: title, url })} target={app.id === 'sms' ? undefined : '_blank'} rel="noopener noreferrer" onclick={() => (buzz('tap'), setTimeout(close, 60))}><i style:background={app.back}><svg viewBox="0 0 24 24" width="24" height="24" fill={app.ink} aria-hidden="true"><path d={app.icon} /></svg></i>{app.name}</a>{/if}
				</li>
			{:else}
				{#each { length: 5 }}<li aria-hidden="true"><i class="skeleton"></i></li>{/each}
			{/each}
			{#if !native}<li style:--i={apps.length}><a href="mailto:?subject={encodeURIComponent(title)}&body={encodeURIComponent(url)}" onclick={() => setTimeout(close, 60)}><i><Mail size={21} strokeWidth={1.75} /></i>Email</a></li>{/if}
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
		box-shadow: 0 0 0 1px var(--feed-rule), 0 18px 44px -18px rgb(0 0 0 / 0.7);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
	}
	.meanwhile {
		display: grid;
		place-items: center;
		align-content: center;
		gap: 0.75rem;
		height: 100%;
		padding: 1.5rem;
		text-align: center;
		color: #fff;
	}
	b {
		font: 400 1.25rem/1.15 var(--title);
		text-wrap: balance;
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
		box-shadow: inset 0 0 0 1px var(--feed-rule);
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
	/* They come in one after the other, from the side they can be pushed to. */
	@media (prefers-reduced-motion: no-preference) {
		.apps li:not([aria-hidden]) {
			animation: come 0.45s var(--ease) backwards;
			animation-delay: calc(min(var(--i), 7) * 28ms + 60ms);
		}
	}
	@keyframes come {
		from {
			opacity: 0;
			transform: translateX(18px);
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
