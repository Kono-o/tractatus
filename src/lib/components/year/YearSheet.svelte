<script lang="ts">
	import Copy from '@lucide/svelte/icons/copy';
	import Download from '@lucide/svelte/icons/download';
	import Link2 from '@lucide/svelte/icons/link-2';
	import Share from '@lucide/svelte/icons/share';
	import { untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { errorMessage } from '$lib/api/errors';
	import { shareYear } from '$lib/api/queries';
	import type { Year } from '$lib/api/schema';
	import { accessToken } from '$lib/api/supabase';
	import { bytesOf, card, cardAt, pngOf, type Card } from '$lib/cards';
	import { base64, saveFile } from '$lib/download';
	import { stamp } from '$lib/format';
	import { sharedYearHref } from '$lib/links';
	import { isNativeApp } from '$lib/native';
	import { sharing } from '$lib/native/sharing';
	import { unfold } from '$lib/motion';
	import { siteOrigin } from '$lib/site';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import { LIGHTS, sayingOf, scenesOf, type SceneId } from '$lib/year';
	import Eye from '../Eye.svelte';
	import Sheet from '../Sheet.svelte';

	/** A slide of the year as a picture, to keep or to send, and the link to all of it. */
	let { y, own, scene, onclose }: { y: Year; own: boolean; scene: SceneId; onclose: () => void } = $props();

	const native = isNativeApp();
	const scenes = $derived([...scenesOf(y).filter((id) => id === 'sum'), ...scenesOf(y).filter((id) => id !== 'sum')]);
	let chosen = $state(untrack(() => scene));
	let shape = $state<'story' | 'square'>('story');
	const { username, userId } = $derived(y.reader);
	const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
	const path = $derived(sharedYearHref(username, y.year!));
	const address = $derived(`${siteOrigin()}/api/og${own ? `/year/${y.year}` : path}?scene=${chosen}&shape=${shape}${own ? `&zone=${encodeURIComponent(zone)}&of=${userId}` : ''}&v=${stamp(y)}`);
	const title = $derived(`@${username}’s ${y.year}`);

	let drawn = $state.raw<Card | null>(null);
	let failed = $state(false);
	let attempt = $state(0);
	$effect(() => {
		void attempt;
		const wanted = address;
		drawn = cardAt(wanted) ?? null;
		failed = false;
		if (!drawn) card(wanted, own ? accessToken : undefined).then((found) => wanted === address && (drawn = found), () => wanted === address && (failed = true));
	});
	const name = $derived(`tractatus-${y.year}-${chosen === 'sum' || chosen === 'open' ? username : sayingOf(y, chosen).name.toLowerCase().replaceAll(' ', '-')}.jpg`);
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

	/** The slide they came from may be further along than fits. */
	const toChosen = (row: HTMLElement) => {
		const it = row.querySelector<HTMLElement>('[aria-pressed=true]');
		if (it) row.scrollLeft = it.offsetLeft - row.offsetLeft - (row.clientWidth - it.offsetWidth) / 2;
	};

	let open = $state(untrack(() => y.shared || !own));
	let busy = $state(false);
	const link = () => run(() => navigator.clipboard.writeText(new URL(path, siteOrigin()).href), () => toasts.copied('Link copied', 'link'));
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
	<Sheet title="Share {own ? 'your' : title.replace(/ \d+$/, '')} {y.year}" lit={{ mood: LIGHTS[chosen], strength: 0.7 }} {onclose}>
		<div class="look {shape}">
			{#if drawn}<img src={drawn.src} alt="{sayingOf(y, chosen, own).name}, as a picture" in:fade={{ duration: 260 }} />
			{:else if failed}<div class="wait"><p>The picture could not be drawn.</p><button type="button" class="btn" onclick={() => attempt++}>Try again</button></div>
			{:else}<div class="wait" role="status" aria-label="Drawing it"><Eye open={1} from={0} mood="reading" size={44} /></div>{/if}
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

		{#if own}
			<label class="open">
				<span><b>Anyone with the link can see it</b><small>All the slides, without messages or who you talk to.</small></span>
				<input type="checkbox" role="switch" checked={open} disabled={busy} onchange={(e) => change(e.currentTarget.checked)} />
			</label>
		{/if}
		{#if open}<div transition:unfold><button type="button" class="btn btn--block" disabled={busy} onclick={link}><Link2 size={17} />Copy link</button></div>{/if}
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
	@media (min-width: 640px) {
		.look {
			height: min(27rem, 38dvh);
		}
		.square > * {
			width: min(100%, 38dvh);
		}
		.slides {
			flex-wrap: wrap;
			justify-content: center;
		}
	}
	@media (max-width: 639px) {
		.slides {
			margin-inline: calc(-1 * var(--pad));
			padding-inline: var(--pad);
		}
	}
</style>
