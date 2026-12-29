<script lang="ts" module>
	import type { ThinkerId } from '$lib/year';
	const FACES = import.meta.glob<string>('../../thinkers/*.jpg', { query: '?url', import: 'default', eager: true });
	const faceOf = (id: ThinkerId) => FACES[`../../thinkers/${id}.jpg`];
</script>

<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import { portraitsOf, type Portrait } from '$lib/api/portraits';
	import type { Year } from '$lib/api/schema';
	import { REACH, SPARK, STAMP, TILT, cloths, duotone, icon, legible, marksOf, perforated, sealing, stampsOf, thanksFor } from '$lib/poster';
	import { APART, keepsakes, openBook } from '$lib/spread';
	import { shelfOf } from '$lib/sum';
	import { woven } from '$lib/texture';
	import cloth from '$lib/textures/cloth.png';
	import paper from '$lib/textures/paper.png';
	import { thinkerOf } from '$lib/year';
	import Cover from '../Cover.svelte';
	import Eye from '../Eye.svelte';
	import Shelf from '../Shelf.svelte';
	import Counter from './Counter.svelte';
	import Drawn from './Drawn.svelte';

	/** The whole year on one page. The sheet it stands on is behind the slide. The picture of it is drawn by the server, from the same parts. */
	let { y, inks }: { y: Year; inks: readonly string[] } = $props();
	const shelf = $derived(shelfOf(y).map(({ book, faced }) => ({ ...book, faced })));
	const marks = $derived(marksOf(y));
	const ribbons = $derived(cloths(inks, marks.length));
	const thinker = $derived(thinkerOf(y));
	const pages = $derived(openBook(y, inks));
	const things = $derived(keepsakes(y, thinker, inks));
	const stamps = $derived(stampsOf(y));
	const papers = $derived(cloths(inks, Math.max(2, stamps.length)));
	const edge = perforated(STAMP.w, STAMP.h);

	let faces = $state.raw<Portrait[]>([]);
	$effect(() => void portraitsOf(stamps.flatMap(({ author }) => author ?? [])).then((found) => (faces = found)));
	const stuck = $derived(stamps.map((stamp) => ({ ...stamp, face: faces.find(({ name }) => name === stamp.author)?.src })));
	const credits = $derived(thanksFor(thinker, faces.flatMap(({ credit }) => credit ?? [])));
	const two = (ink: string) => {
		const [dark, light] = duotone(ink);
		return `--dark:${dark};--light:${light}`;
	};
	/** Where nothing is to be read. */
	const GLINTS = [[0, 4.5, 2.6], [100, 7, 3], [102, 13, 1.3], [-1.5, 9, 1.2]];
</script>

<div class="poster">
	<div class="front">
		<div class="figures" aria-label={String(y.year)}>{#each String(y.year) as digit, i (i)}<span aria-hidden="true"><b style:--i={i}>{digit}</b></span>{/each}</div>
		<svg class="glints" viewBox="0 0 100 50" aria-hidden="true">{#each GLINTS as [x, z, r], i (i)}<g transform="translate({x} {z}) scale({r * 0.103})"><path d={SPARK} fill={i % 3 ? inks[i % 3] : '#fff'} style:--i={i} /></g>{/each}</svg>
		<div class={['books', { bare: !shelf.length }]}>{#if shelf.length}<Shelf books={shelf} faced={({ faced }) => faced} rows={1} centred gap={0} most={400} lasts={700} delay={550} />{/if}</div>
		<dl>
			{#each marks as { id, value, unit, label }, i (id)}
				<div class="mark" style="--i:{i};--reach:{REACH[i]};--ink:{legible(ribbons[i])};--cloth:{ribbons[i]};--set:{Math.min(1, 4.1 / (value.length + (unit ? 1 : 0)))};--fit:{Math.min(1, 10.5 / label.length)}">
					<div class="ribbon">
						<!-- eslint-disable-next-line svelte/no-at-html-tags -- one of our own drawings -->
						<span class="icon" aria-hidden="true">{@html icon(id, 'currentColor')}</span>
						<dd>{#if /^[\d,]+$/.test(value)}<Counter to={Number(value.replaceAll(',', ''))} delay={900 + i * 70} />{:else}{value}{/if}{#if unit}<small>{unit}</small>{/if}</dd>
						<dt>{label}</dt>
					</div>
				</div>
			{/each}
		</dl>
	</div>

	{#if stamps.length}
		<div class="post">
			<ul>
				{#each stuck as { author, book, name, note, face }, i (`${author ?? ''} ${book.title}`)}
					<li style="--i:{i};--tilt:{TILT[i % 4]}deg;--cloth:{papers[i]};--fit:{Math.min(1, 11.6 / name.length)};{two(papers[i])}">
						<svg viewBox="-1 -1 {STAMP.w + 2} {STAMP.h + 2}" aria-hidden="true"><pattern id="stamp-{i}" patternUnits="userSpaceOnUse" x={i * 97} y={i * 61} width="384" height="384"><image href={paper} width="384" height="384" /></pattern><path d={edge} fill="#fbfaff" /><path d={edge} fill="url(#stamp-{i})" /></svg>
						<div class="art">{#if face}<span class="duo"><img src={face} alt="" /></span>{:else}<span class="cover"><Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} author={book.bookAuthor} eager /></span>{/if}</div>
						<b>{name}</b><small>{note}</small>
					</li>
				{/each}
			</ul>
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- one of our own drawings -->
			<span class="seal" aria-hidden="true" style:color={legible(papers[0])}><svg viewBox="0 0 130 130">{@html woven(sealing(papers[0]), { cloth, paper })}<circle class="ring" cx="65" cy="65" r="49" /></svg><span><Eye open={0} size={40} stroke={1.9} />{y.year}</span></span>
		</div>
	{/if}
	{#if pages}<div class="pages"><Drawn thing={pages} /></div>{/if}
	{#if things.length}
		<div class="things" style={two(inks[0])} style:--gap={APART}>
			{#each things as thing, i (thing.id)}<div style:--wide={thing.w} style:--i={i}><Drawn {thing} face={thinker ? faceOf(thinker.id) : undefined} /></div>{/each}
		</div>
	{/if}

	{#if thinker || stamps.length}<p class="credits">{credits}</p>{/if}
</div>

<style>
	/* Everything is as large as on the picture that is sent, where the page is 968 wide, times `--p`. */
	.poster {
		--p: min(calc(100cqw / 968), calc(100cqh / 1745));
		--many: 4;
		--stamp: 1.24;
		--high: 304;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		width: calc(var(--p) * 968);
		height: 100%;
		max-height: calc(var(--p) * 1800);
		margin: auto;
	}
	/* A year that has only begun has less to show, and that stands together. */
	.poster:not(:has(.post)) {
		justify-content: center;
		gap: calc(var(--p) * 110);
	}
	.front {
		position: relative;
	}
	.figures {
		display: flex;
		justify-content: center;
		font: 400 calc(var(--p) * 412) / 0.72 var(--title);
		font-variant-numeric: lining-nums;
		letter-spacing: -0.045em;
	}
	.figures span {
		overflow: clip;
		height: 0.86em;
		margin-block: -0.07em;
	}
	.figures b {
		position: relative;
		top: 0.17em;
		display: block;
		font-weight: inherit;
		animation: up 0.9s calc(0.1s + var(--i) * 0.07s) var(--ease) backwards;
	}
	.glints {
		position: absolute;
		inset: 0 0 auto;
		width: 100%;
		overflow: visible;
	}
	.glints path {
		animation: glint 0.7s calc(1.5s + var(--i) * 0.17s) var(--ease) backwards;
	}
	.books {
		--board: rgb(255 255 255 / 0.5);
		position: relative;
		z-index: 1;
		height: calc(var(--p) * 308);
		margin-top: calc(var(--p) * -107);
	}
	/* The board is there before there is a book. */
	.bare {
		height: calc(var(--p) * 12);
		margin: calc(var(--p) * 24) calc(var(--p) * -10) 0;
		border-radius: 0.25rem;
		background: var(--board);
	}

	/* Ribbons under the board, each let down a little after the last. */
	dl {
		--gap: calc(var(--p) * 20);
		--wide: calc((var(--p) * 944 - var(--gap) * (var(--many) - 1)) / var(--many));
		display: flex;
		justify-content: center;
		gap: var(--gap);
		height: calc(var(--p) * var(--high));
	}
	.mark {
		width: var(--wide);
		height: calc(100% * var(--reach));
		filter: drop-shadow(0 calc(var(--p) * 9) calc(var(--p) * 9) rgb(0 0 0 / 0.34));
		transform-origin: top;
		animation: sway 1.6s calc(0.95s + var(--i) * 0.09s) ease-out backwards;
	}
	.mark:nth-child(5) {
		display: none;
	}
	.ribbon {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		height: 100%;
		padding-bottom: calc(var(--wide) * 0.27);
		background: linear-gradient(rgb(0 0 0 / 0.34), rgb(0 0 0 / 0) 10%, rgb(255 255 255 / 0.09) 55%, rgb(0 0 0 / 0.1)), var(--weave) 0 0 / calc(var(--p) * 144), var(--cloth);
		color: var(--ink);
		clip-path: polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - var(--wide) * 0.18), 0 100%);
		animation: let-down 0.8s calc(0.8s + var(--i) * 0.09s) var(--ease) backwards;
	}
	/* The thread along its sides. */
	.ribbon::before {
		content: '';
		position: absolute;
		inset: 0 6.5% calc(var(--wide) * 0.12);
		border-inline: 1px dashed;
		opacity: 0.36;
	}
	.icon {
		width: max(1rem, calc(var(--p) * 44));
		margin-bottom: calc(var(--p) * 18);
	}
	.icon :global(svg) {
		display: block;
	}
	dd {
		display: flex;
		align-items: baseline;
		gap: 0.08em;
		font: 400 calc(var(--p) * 80 * var(--set)) / 0.84 var(--title);
		font-variant-numeric: lining-nums;
		letter-spacing: -0.04em;
	}
	dd small {
		font: 420 0.5em/0.8 var(--title);
	}
	dt {
		order: 1;
		margin-top: calc(var(--p) * 14);
		font: 520 max(0.625rem, calc(var(--p) * 27 * var(--fit))) / 1.1 var(--ui);
		letter-spacing: 0;
		white-space: nowrap;
	}

	.pages {
		animation: rise-in 0.8s 1.5s var(--ease) backwards;
	}
	/* As they fell. */
	.things {
		display: flex;
		justify-content: center;
		gap: calc(var(--p) * var(--gap));
	}
	.things > div {
		width: calc(var(--p) * 0.968 * var(--wide));
		animation: stuck 0.5s calc(2.2s + var(--i) * 0.13s) var(--ease) backwards;
	}
	/* A photograph in two inks. */
	.duo {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		background: var(--light);
		isolation: isolate;
	}
	.duo img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 50% 0;
		filter: grayscale(1) contrast(1.18);
		mix-blend-mode: multiply;
	}
	.duo::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--dark);
		mix-blend-mode: screen;
	}
	.post {
		--s: calc(var(--p) * var(--stamp));
		position: relative;
		width: fit-content;
		margin-inline: auto;
	}
	.post ul {
		display: flex;
		gap: calc(var(--p) * 37);
	}
	.post li {
		position: relative;
		width: calc(var(--s) * 214);
		height: calc(var(--s) * 268);
		padding: calc(var(--s) * 19);
		color: var(--dark);
		rotate: var(--tilt);
		filter: drop-shadow(0 calc(var(--p) * 9) calc(var(--p) * 9) rgb(0 0 0 / 0.36));
		animation: stuck 0.5s calc(1.7s + var(--i) * 0.13s) var(--ease) backwards;
	}
	.post li:nth-child(4) {
		display: none;
	}
	.post li > svg {
		position: absolute;
		inset: 0;
		z-index: -1;
	}
	.post .art {
		display: grid;
		grid-template: 100% / 100%;
		place-items: center;
		height: calc(var(--s) * 174);
		background: var(--cloth);
	}
	.cover {
		width: 56%;
	}
	.post b {
		display: block;
		margin-top: calc(var(--s) * 9);
		font: 440 calc(var(--s) * 27 * var(--fit)) / calc(var(--s) * 27) var(--title);
		letter-spacing: -0.02em;
		white-space: nowrap;
	}
	.post small {
		display: block;
		margin-top: calc(var(--s) * 3);
		font: 500 max(0.5625rem, calc(var(--s) * 18.5)) / 1.1 var(--ui);
		opacity: 0.8;
	}
	.seal {
		position: absolute;
		top: calc(var(--p) * -48);
		right: calc(var(--p) * -32);
		width: calc(var(--p) * 132);
		rotate: 12deg;
		animation: stuck 0.45s 2.5s var(--ease) backwards;
	}
	.seal svg {
		display: block;
	}
	.seal .ring {
		fill: none;
		stroke: currentColor;
		stroke-opacity: 0.5;
		stroke-width: 2;
		stroke-dasharray: 4 4.55;
	}
	.seal > span {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		font: 420 calc(var(--p) * 31) / 0.9 var(--title);
	}
	.seal > span :global(svg) {
		width: calc(var(--p) * 42);
		height: calc(var(--p) * 36);
	}
	.credits {
		font: 450 max(0.5rem, calc(var(--p) * 17)) / 1.2 var(--ui);
		color: rgb(255 255 255 / 0.62);
		text-align: center;
		text-wrap: balance;
		animation: fade-in 0.6s 2.4s backwards;
	}

	/* Side by side, where there is the width for it. */
	@container (min-aspect-ratio: 1.15) {
		.poster {
			--p: min(calc(100cqw / 2060), calc(100cqh / 890));
			--many: 5;
			--high: 280;
			--stamp: 1;
			display: grid;
			grid-template: auto auto auto auto / calc(var(--p) * 968) calc(var(--p) * 968);
			align-content: center;
			gap: calc(var(--p) * 30) calc(var(--p) * 110);
			width: fit-content;
			max-height: none;
		}
		.front {
			grid-area: 1 / 1 / 5 / 1;
			align-self: center;
		}
		.mark:nth-child(5),
		.post li:nth-child(4) {
			display: block;
		}
		.credits {
			text-align: left;
		}
	}
	/* The buttons need the room on the smallest of phones. */
	@media (max-width: 480px) and (max-height: 620px) {
		.credits {
			display: none;
		}
	}
	@keyframes up {
		from {
			transform: translateY(105%);
		}
	}
	@keyframes glint {
		from {
			opacity: 0;
			transform: scale(0) rotate(-60deg);
		}
	}
	@keyframes let-down {
		from {
			transform: translateY(-101%);
		}
	}
	@keyframes sway {
		from {
			rotate: 0deg;
		}
		25% {
			rotate: 1.6deg;
		}
		55% {
			rotate: -1deg;
		}
		80% {
			rotate: 0.4deg;
		}
	}
	@keyframes write {
		from {
			transform: scaleX(0);
		}
	}
	@keyframes stuck {
		from {
			opacity: 0;
			scale: 1.5;
		}
	}
</style>
