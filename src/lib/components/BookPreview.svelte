<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Expand from '@lucide/svelte/icons/expand';
	import X from '@lucide/svelte/icons/x';
	import { fade } from 'svelte/transition';
	import type { BookDetails } from '$lib/api/books';
	import type { BookPage } from '$lib/api/schema';
	import { count } from '$lib/format';
	import { modal } from '$lib/modal';
	import { outOf, swap } from '$lib/motion';
	import Cover from './Cover.svelte';
	import Stars from './Stars.svelte';

	let { book, reviews }: {
		book: BookDetails & { cover: string | null };
		reviews: BookPage['reviews'];
	} = $props();

	/** It is taken off the page, opened, and put back where it was. */
	let open = $state(false);
	/** And until it is back, its place on the page is empty. */
	let away = $state(false);
	let model: HTMLButtonElement;
	const place = () => model;

	let index = $state(0);
	/** However far it was read, it shuts on its way back. */
	const close = () => ((index = 0), (open = false));
	const notes = $derived(reviews.filter((r) => r.review?.trim() && !r.spoilers).slice(0, 5));
	const last = $derived(notes.length + 1);
	const current = $derived(Math.min(index, last));
	const label = $derived(current === 0 ? 'Cover' : current === 1 ? 'About' : 'Review');
	const facts = $derived([book.year, book.pages && count(book.pages, 'page'), book.editions && count(book.editions, 'edition')].filter(Boolean).join(', '));

	function tilt(event: PointerEvent) {
		if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const target = event.currentTarget as HTMLElement;
		const rect = target.getBoundingClientRect();
		target.style.setProperty('--pitch', `${3 - 6 * (event.clientY - rect.top) / rect.height}deg`);
		target.style.setProperty('--yaw', `${-19 + 10 * (event.clientX - rect.left) / rect.width}deg`);
	}
	function reset(event: PointerEvent) {
		const target = event.currentTarget as HTMLElement;
		target.style.removeProperty('--pitch');
		target.style.removeProperty('--yaw');
	}
	function turn(direction: number) {
		index = Math.max(0, Math.min(last, current + direction));
	}
	function key(event: KeyboardEvent) {
		if (!open || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
		event.preventDefault();
		turn(event.key === 'ArrowRight' ? 1 : -1);
	}

	let start: { x: number; y: number } | null = null;
	function swipe(event: TouchEvent) {
		if (!start) return;
		const dx = event.changedTouches[0].clientX - start.x;
		const dy = event.changedTouches[0].clientY - start.y;
		start = null;
		if (Math.abs(dx) > 45 && Math.abs(dx) > 2 * Math.abs(dy)) turn(dx < 0 ? 1 : -1);
	}
</script>

<svelte:window onkeydown={key} />

<button type="button" class="model" aria-label="Preview {book.title}" title="Preview cover and details"
	onpointermove={tilt} onpointerleave={reset} onpointercancel={reset}
	bind:this={model} onclick={() => { index = 0; open = away = true; }}>
	<span class={['volume', { away }]} aria-hidden="true">
		<span class="edge"></span>
		<span class="foot"></span>
		<Cover src={book.cover} title={book.title} author={book.author} eager />
		<span class="gloss"></span>
	</span>
	<span class={['expand', { away }]}><Expand size={14} /></span>
</button>

{#if open}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
	<dialog {@attach modal(close)} aria-label="Book preview" oncancel={(e) => (e.preventDefault(), close())} onclick={(e) => (e.target as Element).matches('dialog, .dark') && close()}>
		<div class="dark" transition:fade|global={{ duration: 280 }}></div>
		<div class="stage" role="group" aria-label="Book pages" in:outOf|global={{ place, turn: -14, duration: 560 }} out:outOf|global={{ place, turn: -14, duration: 380 }} onoutroend={(e) => e.target === e.currentTarget && (away = false)}
			ontouchstart={(e) => (start = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null)}
			ontouchend={swipe} ontouchcancel={() => (start = null)}>
			{#each Array(last + 1) as _, i (i)}
				<div class={['leaf', { turned: i < current }]} style:z-index={last + 1 - i} inert={i !== current}>
					{#if i === 0}
						<button class="jacket" type="button" aria-label="Open {book.title}" onclick={() => turn(1)}>
							<Cover src={book.cover} title={book.title} author={book.author} eager />
						</button>
					{:else}
						<!-- Keyboard users need to scroll long descriptions and reviews. -->
						<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
						<section class="paper" tabindex="0" aria-label={i === 1 ? 'About the book' : 'Reader review'}>
							{#if i === 1}
								<h3>{book.title}</h3>
								{#if book.author}<p class="by">{book.author}</p>{/if}
								{#if facts}<small>{facts}</small>{/if}
								{#if book.description}<p class="text">{book.description}</p>{/if}
								{#if book.subjects.length}<small>{book.subjects.slice(0, 5).join(', ')}</small>{/if}
							{:else}
								{const note = $derived(notes[i - 2])}
								<small>Reader review</small>
								<h3>@{note.author.username}</h3>
								{#if note.rating}<Stars value={note.rating} size={15} />{/if}
								<p class="text">{note.review}</p>
							{/if}
						</section>
					{/if}
				</div>
			{/each}
		</div>
		<button type="button" class="iconbtn shut" aria-label="Close" onclick={close} transition:fade|global={{ duration: 200 }}><X size={20} /></button>
		<div class="controls" in:swap|global={{ duration: 380, y: 24 }} out:swap|global={{ duration: 160, y: 12 }}>
			<button type="button" class="btn" aria-label="Previous page" disabled={current === 0} onclick={() => turn(-1)}><ArrowLeft size={17} /></button>
			<span aria-live="polite">{label}, {current + 1} of {last + 1}</span>
			<button type="button" class="btn" aria-label="Next page" disabled={current === last} onclick={() => turn(1)}><ArrowRight size={17} /></button>
		</div>
	</dialog>
{/if}

<style>
	.model {
		display: block;
		position: relative;
		width: 100%;
		perspective: 100rem;
		container-type: inline-size;
		cursor: zoom-in;
	}
	.volume {
		--depth: clamp(8px, 10cqi, 28px);
		display: block;
		position: relative;
		transform-style: preserve-3d;
		transform: rotateX(var(--pitch, 2deg)) rotateY(var(--yaw, -14deg));
		box-shadow: 0 12px 22px -10px #0007;
		transition: transform 220ms var(--ease);
	}
	.edge, .foot, .gloss, .expand { position: absolute; pointer-events: none; }
	.edge, .foot {
		background: repeating-linear-gradient(var(--direction, 90deg), #dedbd3, #f3f1ec 2px, #c3bfb5 3px);
		box-shadow: inset 0 0 4px #35241366;
	}
	.edge {
		inset: 1% auto 1% calc(100% - 1px);
		width: var(--depth);
		transform-origin: left;
		transform: rotateY(90deg);
		border-right: 2px solid #3b3a38;
	}
	.foot {
		--direction: 0deg;
		inset: calc(100% - 1px) 1% auto 1%;
		height: var(--depth);
		transform-origin: top;
		transform: rotateX(-90deg);
		border-bottom: 2px solid #3b3a38;
	}
	.gloss {
		inset: 0;
		border-radius: 4px;
		background: linear-gradient(90deg, #0003, #fff2 2%, #0002 4%, transparent 7%), linear-gradient(115deg, #fff1, transparent 55%);
	}
	.expand {
		right: 0.375rem;
		bottom: 0.375rem;
		padding: 0.375rem;
		background: #000a;
		color: white;
		border-radius: 50%;
		opacity: 0;
		scale: 0.8;
		transition: opacity 0.2s, scale 0.3s var(--spring);
	}
	.model:is(:hover, :focus-visible) .expand {
		opacity: 1;
		scale: 1;
	}
	@media (hover: none) {
		.expand {
			opacity: 1;
			scale: 1;
		}
	}
	.away {
		visibility: hidden;
	}
	dialog {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		background: none;
		color: var(--ink);
		overflow: clip;
	}
	dialog::backdrop {
		background: none;
	}
	dialog:is([open], :popover-open) {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 1.75rem;
		padding: calc(var(--safe-top) + 3.5rem) var(--pad) calc(var(--safe-bottom) + 1rem);
	}
	.dark {
		position: absolute;
		inset: 0;
		background: var(--bg);
	}
	.shut {
		position: absolute;
		top: calc(0.75rem + var(--safe-top));
		right: 0.75rem;
	}
	.stage {
		position: relative;
		width: min(84vw, 25rem, (100dvh - 13rem) * 2 / 3);
		aspect-ratio: 2 / 3;
		perspective: 75rem;
		touch-action: pan-y pinch-zoom;
		border-radius: 4px;
		box-shadow: 1px 1px #b4b0a7, 3px 3px #e4e1d9, 4px 4px #8f8b82, 0 12px 22px -8px #0006;
	}
	.leaf {
		position: absolute;
		inset: 0;
		transform-origin: left center;
		/* What is on a leaf scrolls, and so is drawn apart from it and has to be told as well. */
		transform-style: preserve-3d;
		border-radius: 4px;
	}
	.leaf, .leaf::after, .leaf > * { backface-visibility: hidden; }
	.leaf::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: linear-gradient(90deg, #1d140b33, transparent 28%, #fff3);
		pointer-events: none;
		opacity: 0;
	}
	/* Hidden once it has turned, or its words would show through from behind. */
	.turned { transform: rotateY(-105deg); visibility: hidden; }
	.jacket { display: block; width: 100%; cursor: pointer; }
	/* Paper is paper, whatever the theme around it. */
	.paper {
		--ink: #17150f;
		--muted: #524e46;
		--hint: #716c62;
		--rule: #dedad0;
		--star: #17150f;
		--card: #faf8f3;
		color: var(--ink);
		height: 100%;
		padding: 12% 9% 10% 11%;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		border-radius: inherit;
		background: linear-gradient(90deg, #0002, transparent 9%), var(--card);
		font: 1.0625rem/1.5 var(--text);
		text-align: center;
	}
	.paper:focus-visible { outline-offset: -3px; }
	h3 { font-size: 1.75rem; line-height: 1.1; margin-block: 0.75rem; }
	.by { font-style: italic; }
	small { display: block; margin-top: 0.5rem; color: var(--hint); font: 0.8125rem/1.5 var(--ui); }
	.text {
		margin-block: 1.25rem;
		padding-top: 1rem;
		border-top: 1px solid;
		border-image: var(--hair);
		text-align: left;
		white-space: pre-line;
	}
	.controls { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 1rem; width: 100%; }
	.controls span { min-width: 8rem; text-align: center; font-size: 0.8125rem; color: var(--muted); font-variant-numeric: tabular-nums; }
	@media (prefers-reduced-motion: no-preference) {
		.model:active .volume { transform: rotateY(-4deg) scale(0.98); }
		.leaf { transition: transform 420ms cubic-bezier(.33, .05, .35, 1), visibility 420ms; }
		.leaf::after { transition: opacity 340ms; }
		.turned::after { opacity: 1; }
	}
	@media (prefers-reduced-motion: reduce) {
		.turned { transform: none; }
	}
</style>
