<script lang="ts">
	import { tick } from 'svelte';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Expand from '@lucide/svelte/icons/expand';
	import type { BookDetails } from '$lib/api/books';
	import type { BookPage } from '$lib/api/schema';
	import { count } from '$lib/format';
	import Cover from './Cover.svelte';
	import Sheet from './Sheet.svelte';
	import Stars from './Stars.svelte';

	let { book, reviews }: {
		book: BookDetails & { cover: string | null };
		reviews: BookPage['reviews'];
	} = $props();

	let trigger = $state<HTMLButtonElement>();
	let open = $state(false);

	async function close() {
		open = false;
		await tick();
		trigger?.focus({ preventScroll: true });
	}

	let index = $state(0);
	const notes = $derived(reviews.filter((r) => r.review?.trim() && !r.spoilers).slice(0, 5));
	const last = $derived(notes.length + 1);
	const current = $derived(Math.min(index, last));
	const label = $derived(current === 0 ? 'Cover' : current === 1 ? 'About' : 'Review');
	const facts = $derived([book.year, book.pages && count(book.pages, 'page'), book.editions && count(book.editions, 'edition')].filter(Boolean).join(' · '));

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

<button type="button" class="model" bind:this={trigger} aria-label="Preview {book.title}" title="Preview cover and details"
	onpointermove={tilt} onpointerleave={reset} onpointercancel={reset}
	onclick={() => { index = 0; open = true; }}>
	<span class="volume" aria-hidden="true">
		<span class="edge"></span>
		<span class="foot"></span>
		<Cover src={book.cover} title={book.title} author={book.author} eager />
		<span class="gloss"></span>
	</span>
	<span class="expand"><Expand size={14} /></span>
</button>

{#if open}
	<Sheet title="Book preview" onclose={close}>
		<div class="stage" role="group" aria-label="Book pages"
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
								{#if book.subjects.length}<small>{book.subjects.slice(0, 5).join(' · ')}</small>{/if}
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
		{#snippet footer()}
			<div class="controls">
				<button type="button" class="btn" aria-label="Previous page" disabled={current === 0} onclick={() => turn(-1)}><ArrowLeft size={17} /></button>
				<span aria-live="polite">{label} · {current + 1} / {last + 1}</span>
				<button type="button" class="btn" aria-label="Next page" disabled={current === last} onclick={() => turn(1)}><ArrowRight size={17} /></button>
			</div>
		{/snippet}
	</Sheet>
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
		background: repeating-linear-gradient(var(--direction, 90deg), #dfd4bd, #f4ecdb 2px, #c4b7a0 3px);
		box-shadow: inset 0 0 4px #35241366;
	}
	.edge {
		inset: 1% auto 1% calc(100% - 1px);
		width: var(--depth);
		transform-origin: left;
		transform: rotateY(90deg);
		border-right: 2px solid #493c30;
	}
	.foot {
		--direction: 0deg;
		inset: calc(100% - 1px) 1% auto 1%;
		height: var(--depth);
		transform-origin: top;
		transform: rotateX(-90deg);
		border-bottom: 2px solid #493c30;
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
		background: #15120f99;
		color: white;
		border-radius: 6px;
	}
	.stage {
		position: relative;
		width: min(96%, max(10rem, 39dvh));
		aspect-ratio: 2 / 3;
		margin: 0.5rem auto 1rem;
		perspective: 75rem;
		touch-action: pan-y pinch-zoom;
		border-radius: 4px;
		box-shadow: 1px 1px #b9aa94, 3px 3px #e7ddc9, 4px 4px #98866e, 0 12px 22px -8px #0006;
	}
	.leaf {
		position: absolute;
		inset: 0;
		transform-origin: left center;
		backface-visibility: hidden;
		border-radius: 4px;
	}
	.leaf::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: linear-gradient(90deg, #1d140b33, transparent 28%, #fff3);
		pointer-events: none;
		opacity: 0;
	}
	.turned { transform: rotateY(-105deg); }
	.jacket { display: block; width: 100%; cursor: pointer; }
	.paper {
		height: 100%;
		padding: 12% 9% 10% 11%;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		border-radius: inherit;
		background: linear-gradient(90deg, #29190022, transparent 9%), var(--card);
		font: 1rem/1.55 var(--ss);
		text-align: center;
	}
	.paper:focus-visible { outline-offset: -3px; }
	h3 { font-size: 1.5rem; margin-block: 0.625rem; }
	.by { font-style: italic; }
	small { display: block; margin-top: 0.5rem; color: var(--hint); font: 0.75rem/1.5 var(--ui); }
	.text {
		margin-block: 1.25rem;
		padding-top: 1rem;
		border-top: 1px solid var(--rule);
		text-align: left;
		white-space: pre-line;
	}
	.controls { display: flex; align-items: center; justify-content: space-between; width: 100%; }
	.controls span { font-size: 0.8125rem; color: var(--muted); font-variant-numeric: tabular-nums; }
	@media (prefers-reduced-motion: no-preference) {
		.model:active .volume { transform: rotateY(-4deg) scale(0.98); }
		.leaf { transition: transform 420ms cubic-bezier(.33, .05, .35, 1); }
		.leaf::after { transition: opacity 340ms; }
		.turned::after { opacity: 1; }
	}
	@media (prefers-reduced-motion: reduce) {
		.turned { transform: none; visibility: hidden; }
	}
</style>
