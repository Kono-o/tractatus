<script lang="ts">
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import Crop from '@lucide/svelte/icons/crop';
	import { onDestroy } from 'svelte';
	import { errorMessage } from '$lib/api/errors';
	import { COVER, openPicture, uploadCover } from '$lib/api/images';
	import type { EssayCover } from '$lib/api/schema';
	import { smallCopy } from '$lib/pictures';
	import Note from '../Note.svelte';
	import Sheet from '../Sheet.svelte';

	/** Choosing the picture an essay goes by, and which part of it. */
	let {
		pictures,
		start = null,
		onsave,
		onclose
	}: {
		/** Addresses of the pictures already in the essay. */
		pictures: string[];
		/** One of them, chosen before this opened. */
		start?: string | null;
		/** Throw to keep the sheet open with the reason. */
		onsave: (cover: EssayCover) => Promise<void>;
		onclose: () => void;
	} = $props();

	/** Without a bitmap it is somebody else's file, or one that is stored already: it can be placed, not cut. */
	let chosen = $state.raw<{ src: string; width: number; height: number; bitmap: ImageBitmap | null } | null>(null);
	/** The middle of what is kept, as a share of the picture. */
	let middle = $state({ x: 0.5, y: 0.5 });
	let zoom = $state(1);
	let busy = $state(false);
	let error = $state('');
	let holding = $state(false);
	let over = $state(false);
	let filePicker = $state<HTMLInputElement>();
	let frame = $state<HTMLElement>();

	const RATIO = COVER.width / COVER.height;
	/** How much of the picture the frame holds, across and down, before anyone zooms. */
	const least = $derived.by(() => {
		if (!chosen) return { w: 1, h: 1 };
		const shape = chosen.width / chosen.height;
		return shape > RATIO ? { w: RATIO / shape, h: 1 } : { w: 1, h: shape / RATIO };
	});
	const closest = $derived(chosen?.bitmap ? Math.min(5, Math.max(1, (chosen.width * least.w) / 800)) : 1);
	const part = $derived({ w: least.w / zoom, h: least.h / zoom });

	const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
	function place(x: number, y: number, z = zoom) {
		zoom = between(z, 1, closest);
		const [w, h] = [least.w / zoom / 2, least.h / zoom / 2];
		middle = { x: between(x, w, 1 - w), y: between(y, h, 1 - h) };
	}
	/** Closer, with the spot under the fingers staying where it is. */
	function zoomTo(z: number, at = { x: 0.5, y: 0.5 }) {
		const next = between(z, 1, closest);
		const spot = { x: middle.x + (at.x - 0.5) * part.w, y: middle.y + (at.y - 0.5) * part.h };
		place(spot.x - ((at.x - 0.5) * least.w) / next, spot.y - ((at.y - 0.5) * least.h) / next, next);
	}

	function forget() {
		chosen?.bitmap?.close();
		if (chosen?.src.startsWith('blob:')) URL.revokeObjectURL(chosen.src);
		chosen = null;
	}
	onDestroy(forget);

	async function open(file: Blob | undefined) {
		if (!file) return;
		error = '';
		if (!file.type.startsWith('image/')) return void (error = 'That is not a picture.');
		busy = true;
		try {
			const bitmap = await openPicture(file);
			if (bitmap.width < 400 || bitmap.height < 225) {
				bitmap.close();
				throw new Error('That picture is too small for a cover. Try one at least 800 pixels wide.');
			}
			forget();
			chosen = { src: URL.createObjectURL(file), width: bitmap.width, height: bitmap.height, bitmap };
			place(0.5, 0.5, 1);
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
	function use(src: string) {
		error = '';
		const image = new Image();
		image.referrerPolicy = 'no-referrer';
		image.onload = () => {
			forget();
			chosen = { src, width: image.naturalWidth, height: image.naturalHeight, bitmap: null };
			place(0.5, 0.5, 1);
		};
		image.onerror = () => (error = 'That picture could not be loaded.');
		image.src = src;
	}
	// svelte-ignore state_referenced_locally
	if (start) use(start);

	const held = new Map<number, { x: number; y: number }>();
	const inFrame = (x: number, y: number) => {
		const box = frame!.getBoundingClientRect();
		return { x: (x - box.left) / box.width, y: (y - box.top) / box.height };
	};
	const apart = () => {
		const [a, b] = [...held.values()];
		return Math.hypot(a.x - b.x, a.y - b.y);
	};
	const centre = () => {
		const all = [...held.values()];
		return { x: all.reduce((s, p) => s + p.x, 0) / all.length, y: all.reduce((s, p) => s + p.y, 0) / all.length };
	};
	function moved(event: PointerEvent) {
		if (!held.has(event.pointerId)) return;
		const [was, gap] = [centre(), held.size > 1 ? apart() : 0];
		held.set(event.pointerId, inFrame(event.clientX, event.clientY));
		const now = centre();
		place(middle.x - (now.x - was.x) * part.w, middle.y - (now.y - was.y) * part.h);
		if (gap) zoomTo((zoom * apart()) / gap, now);
	}
	function let_go(event: PointerEvent) {
		held.delete(event.pointerId);
		holding = held.size > 0;
	}
	function onkeydown(event: KeyboardEvent) {
		const step = 0.04;
		const by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
		if (by[event.key]) place(middle.x + by[event.key][0] * part.w, middle.y + by[event.key][1] * part.h);
		else if (event.key === '+' || event.key === '=') zoomTo(zoom * 1.12);
		else if (event.key === '-') zoomTo(zoom / 1.12);
		else return;
		event.preventDefault();
	}

	async function save() {
		if (!chosen || busy) return;
		busy = true;
		error = '';
		try {
			const { bitmap, src, width, height } = chosen;
			if (bitmap) await onsave(await uploadCover(bitmap, { x: (middle.x - part.w / 2) * width, y: (middle.y - part.h / 2) * height, width: part.w * width, height: part.h * height }));
			// The same place, as CSS says it: which part of the picture sits on the same part of the frame.
			else {
				const focus = (at: number, share: number) => (share > 0.995 ? 50 : Math.round(((at - share / 2) / (1 - share)) * 100));
				await onsave({ url: src, x: focus(middle.x, part.w), y: focus(middle.y, part.h) });
			}
			onclose();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<svelte:window onpaste={(e) => void open([...(e.clipboardData?.files ?? [])][0])} />

<Sheet title="Cover" wide {onclose}>
	<div class="all">
		{#if chosen}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<div
				class={['frame', { holding }]}
				bind:this={frame}
				role="application"
				tabindex="0"
				aria-label="Move the picture with the arrow keys{closest > 1 ? ', and come closer with plus and minus' : ''}"
				{onkeydown}
				onpointerdown={(e) => {
					e.currentTarget.setPointerCapture(e.pointerId);
					held.set(e.pointerId, inFrame(e.clientX, e.clientY));
					holding = true;
				}}
				onpointermove={moved}
				onpointerup={let_go}
				onpointercancel={let_go}
				{@attach (node) => {
					const wheel = (e: WheelEvent) => {
						if (closest === 1) return;
						e.preventDefault();
						zoomTo(zoom * Math.exp(-e.deltaY * 0.0016), inFrame(e.clientX, e.clientY));
					};
					node.addEventListener('wheel', wheel, { passive: false });
					return () => node.removeEventListener('wheel', wheel);
				}}
			>
				<img
					src={chosen.src}
					alt=""
					draggable="false"
					referrerpolicy="no-referrer"
					style:width="{100 / part.w}%"
					style:height="{100 / part.h}%"
					style:left="{(-(middle.x - part.w / 2) / part.w) * 100}%"
					style:top="{(-(middle.y - part.h / 2) / part.h) * 100}%"
				/>
				<i aria-hidden="true"></i>
			</div>
			{#if closest > 1.05}
				<div class="zoom">
					<button type="button" class="iconbtn" aria-label="Further" onclick={() => zoomTo(zoom / 1.2)}><Minus size={16} /></button>
					<input type="range" min="1" max={closest} step="0.01" aria-label="How close" value={zoom} oninput={(e) => zoomTo(Number(e.currentTarget.value))} />
					<button type="button" class="iconbtn" aria-label="Closer" onclick={() => zoomTo(zoom * 1.2)}><Plus size={16} /></button>
				</div>
			{/if}
			<p>Drag to choose what is shown{closest > 1.05 ? ', pinch or scroll to come closer' : ''}.</p>
		{:else}
			<button
				type="button"
				class={['drop', { over }]}
				data-autofocus
				disabled={busy}
				onclick={() => filePicker?.click()}
				ondragover={(e) => (e.preventDefault(), (over = true))}
				ondragleave={() => (over = false)}
				ondrop={(e) => {
					e.preventDefault();
					over = false;
					void open(e.dataTransfer?.files[0]);
				}}
			>
				<ImagePlus size={26} strokeWidth={1.5} />
				<b>{busy ? 'Opening…' : 'Choose a picture'}</b>
				<small>It is cut and made smaller on this device before it is sent.</small>
			</button>
			{#if pictures.length}
				<h3 class="section-title">From this essay</h3>
				<ul>
					{#each pictures as src, i (src)}
						<li><button type="button" aria-label="Picture {i + 1}" onclick={() => use(src)}><img src={smallCopy(src) ?? src} alt="" loading="lazy" referrerpolicy="no-referrer" /></button></li>
					{/each}
				</ul>
			{/if}
		{/if}
		<Note of={error} />
	</div>
	{#snippet footer()}
		{#if chosen}<button type="button" class="btn first" onclick={() => (pictures.length ? forget() : filePicker?.click())}><ImagePlus size={15} />Another picture</button>
		{:else}<button type="button" class="btn" onclick={onclose}>Cancel</button>{/if}
		<button type="button" class="btn btn--primary" disabled={!chosen || busy} onclick={save}><Crop size={15} />{busy && chosen ? 'Saving…' : 'Use as cover'}</button>
	{/snippet}
</Sheet>
<input
	bind:this={filePicker}
	type="file"
	accept="image/*"
	hidden
	onchange={(e) => {
		void open(e.currentTarget.files?.[0]);
		e.currentTarget.value = '';
	}}
/>

<style>
	.all {
		display: grid;
		gap: 1rem;
	}
	.frame {
		position: relative;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: 1rem;
		background: var(--surf);
		cursor: grab;
		touch-action: none;
		user-select: none;
	}
	.holding {
		cursor: grabbing;
	}
	.frame img {
		position: absolute;
		max-width: none;
	}
	/* Thirds, while it is being moved. */
	i {
		position: absolute;
		inset: 0;
		opacity: 0;
		transition: opacity 0.25s;
		background:
			linear-gradient(to right, transparent calc(100% / 3 - 1px), rgb(255 255 255 / 0.5) 0 calc(100% / 3), transparent 0 calc(200% / 3 - 1px), rgb(255 255 255 / 0.5) 0 calc(200% / 3), transparent 0),
			linear-gradient(to bottom, transparent calc(100% / 3 - 1px), rgb(255 255 255 / 0.5) 0 calc(100% / 3), transparent 0 calc(200% / 3 - 1px), rgb(255 255 255 / 0.5) 0 calc(200% / 3), transparent 0);
		pointer-events: none;
	}
	.holding i {
		opacity: 1;
	}
	.zoom {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.zoom input {
		flex: 1;
		accent-color: var(--accent);
	}
	p,
	small {
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.drop {
		display: grid;
		place-items: center;
		align-content: center;
		gap: 0.375rem;
		aspect-ratio: 16 / 9;
		padding: 1rem;
		border: 1.5px dashed var(--feed-rule);
		border-radius: 1rem;
		color: var(--hint);
		transition: border-color 0.2s, background-color 0.2s;
	}
	.drop b {
		margin-top: 0.375rem;
		font-weight: 540;
		color: var(--ink);
	}
	.drop:hover,
	.over {
		border-color: var(--hint);
		background: var(--surf);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
		gap: 0.5rem;
	}
	li button {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: 0.75rem;
		background: var(--surf);
	}
	li img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: scale 0.5s var(--ease);
	}
	li button:hover img {
		scale: 1.05;
	}
	.first {
		margin-right: auto;
	}
</style>
