<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import Copy from '@lucide/svelte/icons/copy';
	import Images from '@lucide/svelte/icons/images';
	import Download from '@lucide/svelte/icons/download';
	import Link2 from '@lucide/svelte/icons/link-2';
	import Share from '@lucide/svelte/icons/share';
	import { onMount, untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { errorMessage } from '$lib/api/errors';
	import { shareYear } from '$lib/api/queries';
	import type { Year } from '$lib/api/schema';
	import { accessToken } from '$lib/api/supabase';
	import { APPS, type App } from '$lib/apps';
	import { bytesOf, card, cardAt, pngOf, thrifty, type Card } from '$lib/cards';
	import { base64, saveFile } from '$lib/download';
	import { stamp } from '$lib/format';
	import { sharedYearHref } from '$lib/links';
	import { isNativeApp } from '$lib/native';
	import { onPhone, sharing } from '$lib/native/sharing';
	import { unfold } from '$lib/motion';
	import { siteOrigin } from '$lib/site';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import { PAPERS, dyeOn, type Paper } from '$lib/sum';
	import { faceDye, quiet } from '$lib/marble';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import { fromDye, fromSeed } from '$lib/light';
	import { has, sayingOf, scenesOf, type SceneId } from '$lib/year';
	import Eye from '../Eye.svelte';
	import Sheet from '../Sheet.svelte';

	/** A slide of the year as a picture, to keep or to send, and the link to all of it. */
	let { y, own, scene, theirs = null, paper = $bindable('own'), onclose }: { y: Year; own: boolean; scene: SceneId; /** The light they chose for the app, as a paper. */ theirs?: string | null; paper?: Paper; onclose: () => void } = $props();

	const native = isNativeApp();
	const scenes = $derived([...scenesOf(y).filter((id) => id === 'sum'), ...scenesOf(y).filter((id) => id !== 'sum')]);
	// Of a slide with nothing on it there is no picture.
	let chosen = $state(untrack(() => (has(y, scene) ? scene : 'sum')));
	let shape = $state<'story' | 'square'>('story');
	const { username, userId } = $derived(y.reader);
	const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
	const path = $derived(sharedYearHref(username, y.year!));
	const addressOf = (scene: SceneId) => `${siteOrigin()}/api/og${own ? `/year/${y.year}` : path}?scene=${scene}&shape=${shape}${paper !== 'own' ? `&paper=${paper}` : ''}${own ? `&zone=${encodeURIComponent(zone)}&of=${userId}` : ''}&v=${stamp(y)}`;
	const address = $derived(addressOf(chosen));
	const title = $derived(`@${username}’s ${y.year}`);

	let drawn = $state.raw<Card | null>(null);
	/** The one before, for as long as the same thing is drawn in other colours. */
	let before = $state.raw<{ of: string; src: string } | null>(null);
	let failed = $state(false);
	let attempt = $state(0);
	let kept = '';
	$effect(() => {
		void attempt;
		const wanted = address;
		const of = `${chosen} ${shape}`;
		untrack(() => drawn && (before = { of: kept, src: drawn.src }));
		kept = of;
		drawn = cardAt(wanted) ?? null;
		failed = false;
		if (!drawn) card(wanted, own ? accessToken : undefined).then((found) => wanted === address && (drawn = found), () => wanted === address && (failed = true));
	});
	const nameOf = (scene: SceneId) => `tractatus-${y.year}-${scene === 'sum' ? username : sayingOf(y, scene, false).name.toLowerCase().replaceAll(' ', '-')}.jpg`;
	const name = $derived(nameOf(chosen));
	const file = $derived(drawn && new File([drawn.blob], name, { type: 'image/jpeg' }));
	const sendable = $derived(native || Boolean(file && navigator.canShare?.({ files: [file] })));

	async function run(work: () => Promise<unknown>, said?: () => void) {
		buzz('tap');
		try {
			await work();
			said?.();
		} catch (e) {
			// They looked at what the phone offers and left again.
			if (!(e instanceof DOMException && e.name === 'AbortError')) toasts.error(errorMessage(e));
		}
	}
	const send = () => run(async () => (native ? (await sharing()).it.send({ title, picture: base64(await bytesOf(drawn!.blob)) }) : navigator.share({ files: [file!], title })));
	const save = () => run(async () => saveFile(name, await bytesOf(drawn!.blob), 'image/jpeg'));
	const copy = () =>
		run(async () => {
			if (native) return (await sharing()).it.copy({ picture: base64(await bytesOf(drawn!.blob)) });
			// A promise, because Safari wants to be asked while the finger is still there.
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngOf(drawn!.blob) })]);
		}, () => toasts.copied('Picture copied'));

	/* ── All of them at once ── */
	/** How many are there. The rest are drawn while somebody looks at the first, one after the other. */
	let there = $state(0);
	let gathering = $state(false);
	const asked = () => (own ? accessToken : undefined);
	async function gather(on: () => boolean): Promise<File[]> {
		const files: File[] = [];
		for (const id of scenes) {
			if (!on()) return [];
			const { blob } = await card(addressOf(id), asked());
			there = files.push(new File([blob], nameOf(id), { type: 'image/jpeg' }));
		}
		return files;
	}
	let waiting: File[] | null = $state.raw(null);
	$effect(() => {
		void [shape, paper];
		let on = true;
		waiting = null;
		there = 0;
		if (drawn && !untrack(thrifty)) gather(() => on).then((files) => on && (waiting = files), () => {});
		return () => (on = false);
	});
	/** Where a phone takes several pictures it gets them, and a folder of them otherwise. */
	const saveAll = () =>
		run(async () => {
			gathering = true;
			try {
				const files = waiting ?? (await gather(() => true));
				if (!native && matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
					// It has to be asked right after a press. If they took too long, the next one does it.
					waiting = files;
					return await navigator.share({ files, title }).catch((e) => { if (!(e instanceof DOMException && e.name === 'NotAllowedError')) throw e; });
				}
				const { zipSync } = await import('fflate');
				const inside = Object.fromEntries(await Promise.all(files.map(async (file, i) => [`${String(i + 1).padStart(2, '0')}-${file.name}`, await bytesOf(file)] as const)));
				await saveFile(`tractatus-${y.year}-${username}.zip`, zipSync(inside, { level: 0 }) as Uint8Array<ArrayBuffer>, 'application/zip');
			} finally {
				gathering = false;
			}
		});

	/** In the app a picture goes straight to where people post them. */
	let able = $state.raw(native ? (onPhone.last?.pictures ?? []) : []);
	onMount(() => void (native && onPhone.ask().then((found) => (able = found.pictures))));
	const apps = $derived(APPS.filter(({ id }) => able.includes(id)));
	const sendTo = (app: App) => run(async () => (await sharing()).it.send({ app: app.id, title, picture: base64(await bytesOf(drawn!.blob)) }));

	/** What is their own: the colours of their picture, and without one those of the face they were given, or on most slides something calmer. */
	const face = $derived(dyeOf(y.reader.avatarUrl) ?? (chosen === 'sum' ? faceDye : quiet)(y.reader.avatarSeed || userId));
	const colours = $derived([...(theirs ? [{ id: theirs, name: 'Your light', dye: dyeOn(theirs) }] : []), ...Object.entries(PAPERS).map(([id, { name, dye }]) => ({ id, name: id === 'own' && theirs ? 'Your picture' : name, dye }))].map(({ dye, ...rest }) => ({ ...rest, dye: dye ?? face })));
	const chosenDye = $derived(dyeOn(paper) ?? (chosen === 'sum' ? face : dyeOf(y.reader.avatarUrl)));

	/** The slide they came from may be further along than fits. */
	const toChosen = (row: HTMLElement) => {
		const it = row.querySelector<HTMLElement>('[aria-pressed=true]');
		if (it) row.scrollLeft = it.offsetLeft - row.offsetLeft - (row.clientWidth - it.offsetWidth) / 2;
	};

	let open = $state(untrack(() => y.shared || !own));
	let busy = $state(false);
	const link = () => run(() => copyText(new URL(path, siteOrigin()).href), () => toasts.copied('Link copied', 'link'));
	async function change(on: boolean) {
		open = on;
		busy = true;
		try {
			const result = await shareYear(y.year!, on);
			if (!result.ok) throw new Error(result.message);
			open = y.shared = result.shared;
		} catch (e) {
			open = !on;
			toasts.error(errorMessage(e));
		}
		busy = false;
	}
</script>

<div class="dark">
	<Sheet wide title="Share {own ? 'your' : title.replace(/ \d+$/, '')} {y.year}" lit={{ mood: chosenDye ? fromDye(chosenDye) : fromSeed(y.reader.avatarSeed || userId), strength: 0.7 }} {onclose}>
		<div class="all-of-it">
		<div class="look {shape}">
			{#if drawn}<img src={drawn.src} alt="{sayingOf(y, chosen, own).name}, as a picture" in:fade={{ duration: 260 }} />
			{:else if failed}<div class="wait"><p>The picture could not be drawn.</p><button type="button" class="btn" onclick={() => attempt++}>Try again</button></div>
			{:else if before?.of === `${chosen} ${shape}`}<img class="old" src={before.src} alt="" />
			{:else}<div class="wait" role="status" aria-label="Drawing it"><Eye open={1} from={0} mood="reading" size={44} /></div>{/if}
		</div>

		<div class="controls">
			<div class="papers" role="group" aria-label="Colour">
				{#each colours as { id, name, dye } (id)}<button type="button" aria-label={name} title={name} aria-pressed={paper === id} onclick={() => (buzz('tick'), (paper = id))}><i style:background="radial-gradient(circle at 70% 25%, {dye[4]}, transparent 60%), radial-gradient(circle at 25% 75%, {dye[2]}, transparent 55%), linear-gradient({dye[0]}, {dye[1]})"></i></button>{/each}
			</div>

		<div class="which">
			<div class="slides" role="group" aria-label="Which slide" {@attach toChosen}>
				{#each scenes as id (id)}<button type="button" aria-pressed={chosen === id} onclick={(e) => ((chosen = id), e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }))}>{sayingOf(y, id, own).name}</button>{/each}
			</div>
			<div class="tabs shapes" role="group" aria-label="Shape">
				{#each [['story', 'Story'], ['square', 'Square']] as const as [id, label] (id)}<button type="button" aria-current={shape === id ? 'true' : undefined} onclick={() => (shape = id)}>{label}</button>{/each}
			</div>
		</div>

		<div class="acts">
			{#if sendable}<button type="button" class="btn btn--primary" disabled={!drawn} onclick={send}><Share size={17} />Share</button>{/if}
			<button type="button" class={['btn', { 'btn--primary': !sendable }]} disabled={!drawn} onclick={save}><Download size={17} />Save image</button>
			<button type="button" class="btn" disabled={!drawn} onclick={copy}><Copy size={17} />Copy{sendable ? '' : ' image'}</button>
		</div>
		<button type="button" class="btn btn--block all" disabled={gathering} onclick={saveAll}><Images size={17} />{gathering && there < scenes.length ? `Drawing ${there + 1} of ${scenes.length}` : `Save all ${scenes.length}`}</button>
		{#if apps.length}
			<ul class="apps" aria-label="Send with">{#each apps as app (app.id)}<li><button type="button" disabled={!drawn} onclick={() => sendTo(app)}><i style:background={app.back}><svg viewBox="0 0 24 24" width="22" height="22" fill={app.ink} aria-hidden="true"><path d={app.icon} /></svg></i>{app.name}</button></li>{/each}</ul>
		{/if}

		{#if own}
			<label class="open">
				<span><b>Anyone with the link can see it</b><small>All the slides, without messages or who you talk to. Your followers see it on their feed.</small></span>
				<input type="checkbox" role="switch" checked={open} disabled={busy} onchange={(e) => change(e.currentTarget.checked)} />
			</label>
		{/if}
		{#if open}<div transition:unfold><button type="button" class="btn btn--block" disabled={busy} onclick={link}><Link2 size={17} />Copy link</button></div>{/if}
		</div>
		</div>
	</Sheet>
</div>

<style>
	.look {
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		place-items: center;
		height: min(27rem, 44dvh);
		margin-bottom: 1rem;
	}
	.look > * {
		grid-area: 1 / 1;
		height: 100%;
		max-width: 100%;
		aspect-ratio: 9 / 16;
		border-radius: 1rem;
		background: #000;
		box-shadow: 0 0 0 1px var(--rule);
	}
	.square > * {
		aspect-ratio: 1;
		height: auto;
		width: min(100%, 27rem, 44dvh);
	}
	.old {
		opacity: 0.4;
	}
	.wait {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 0.75rem;
		padding: 1rem;
		text-align: center;
		font-size: 0.9375rem;
		color: var(--muted);
	}
	.papers {
		display: flex;
		justify-content: center;
		gap: 0.25rem;
		margin-top: -0.25rem;
		padding-bottom: 0.75rem;
	}
	.papers button {
		display: grid;
		place-items: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 50%;
		transition: box-shadow 0.25s;
	}
	.papers i {
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		transition: scale 0.35s var(--spring);
	}
	.papers [aria-pressed='true'] {
		box-shadow: inset 0 0 0 2px var(--accent);
	}
	.papers button:active i {
		scale: 0.86;
	}
	.all {
		margin-top: 0.5rem;
	}
	.apps {
		display: flex;
		gap: 0.25rem;
		margin: 0.875rem calc(-1 * var(--pad)) 0;
		padding-inline: calc(var(--pad) - 0.5rem);
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
	}
	.apps button {
		display: grid;
		justify-items: center;
		gap: 0.375rem;
		width: 4.5rem;
		font: 480 0.75rem/1.2 var(--ui);
		color: var(--muted);
	}
	.apps i {
		display: grid;
		place-items: center;
		width: 3rem;
		height: 3rem;
		border-radius: 50%;
	}
	.which {
		display: grid;
		gap: 0.75rem;
		margin-bottom: 0.875rem;
	}
	.slides {
		display: flex;
		gap: 0.375rem;
		margin-inline: -1.5rem;
		padding-inline: 1.5rem;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
	}
	.slides button {
		flex: none;
		min-height: 2.25rem;
		padding-inline: 0.875rem;
		border-radius: 99px;
		background: var(--btn);
		font: 520 0.875rem/1 var(--ui);
		color: var(--muted);
		transition: background-color 0.2s, color 0.2s;
	}
	.slides [aria-pressed='true'] {
		background: var(--accent);
		color: var(--bg);
	}
	.shapes {
		justify-self: center;
		margin: 0;
	}
	.acts {
		display: flex;
		gap: 0.5rem;
	}
	.acts .btn {
		flex: 1 1 0;
		padding-inline: 0.5rem;
		white-space: nowrap;
	}
	.open {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-top: 1.25rem;
		padding-bottom: 0.875rem;
		cursor: pointer;
	}
	.open span {
		display: grid;
		gap: 0.125rem;
	}
	.open b {
		font: 540 0.9375rem/1.3 var(--ui);
	}
	.open small {
		font-size: 0.8125rem;
		color: var(--hint);
	}
	/* The picture on one side and what to do with it on the other. */
	@media (min-width: 640px) {
		.all-of-it {
			display: grid;
			grid-template-columns: 15rem minmax(0, 1fr);
			align-items: center;
			gap: 1.75rem;
		}
		.look {
			height: 26.75rem;
			margin: 0;
		}
		.square > * {
			width: 100%;
		}
		.slides {
			flex-wrap: wrap;
			margin: 0;
			padding: 0;
		}
		.slides button {
			min-height: 2rem;
			padding-inline: 0.75rem;
			font-size: 0.8125rem;
		}
		.shapes,
		.papers {
			justify-content: start;
			justify-self: start;
			margin-left: -0.375rem;
		}
	}
	@media (max-width: 639px) {
		.slides {
			margin-inline: calc(-1 * var(--pad));
			padding-inline: var(--pad);
		}
	}
</style>
