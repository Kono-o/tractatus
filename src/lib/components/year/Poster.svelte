<script lang="ts" module>
	import type { ThinkerId } from '$lib/year';
	const FACES = import.meta.glob<string>('../../thinkers/*.jpg', { query: '?url', import: 'default', eager: true });
	const faceOf = (id: ThinkerId) => FACES[`../../thinkers/${id}.jpg`];
</script>

<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import { portraitsOf, type Portrait } from '$lib/api/portraits';
	import type { Year } from '$lib/api/schema';
	import { FACE, HALO, REACH, SEAL, SPARK, STAMP, TILT, cloths, duotone, haloOf, icon, legible, marksOf, middleOf, perforated, stampsOf, thanksFor } from '$lib/poster';
	import { shelfOf, spread } from '$lib/sum';
	import Avatar from '../Avatar.svelte';
	import Cover from '../Cover.svelte';
	import Eye from '../Eye.svelte';
	import Shelf from '../Shelf.svelte';
	import Counter from './Counter.svelte';
	import Emblem from './Emblem.svelte';

	/** The whole year on one page. The sheet it stands on is behind the slide. The picture of it is drawn by the server, from the same parts. */
	let { y, inks }: { y: Year; inks: readonly string[] } = $props();
	const shelf = $derived(shelfOf(y).map(({ book, faced }) => ({ ...book, faced })));
	const marks = $derived(marksOf(y));
	const ribbons = $derived(cloths(inks, marks.length));
	const { thinker, lead, name, note } = $derived(middleOf(y));
	const halo = $derived(haloOf(y));
	const tints = $derived(spread(inks, halo?.rays.length ?? 1));
	const stamps = $derived(stampsOf(y));
	const papers = $derived(cloths(inks, Math.max(2, stamps.length)));
	const edge = perforated(STAMP.w, STAMP.h);

	let faces = $state.raw<Portrait[]>([]);
	$effect(() => void portraitsOf(stamps.flatMap(({ author }) => author ?? [])).then((found) => (faces = found)));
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

	<div class="middle">
		<div class="medal">
			{#if halo}
				<svg viewBox="{-HALO} {-HALO} {HALO * 2} {HALO * 2}" aria-hidden="true">
					{#each halo.rays as { d, week, still } (week)}<path class={{ still }} {d} pathLength="1" stroke={still ? '#fff' : tints[week]} style:--w={week} />{/each}
					{#each halo.months as { name, x, y: z }, i (i)}<text {x} y={z}>{name}</text>{/each}
				</svg>
			{/if}
			<span class="face" style="--face:{FACE / HALO};{two(inks[0])}">{#if thinker}<span class="duo"><img src={faceOf(thinker.id)} alt="" /></span>{:else}<Avatar of={y.reader} size={96} eager />{/if}</span>
		</div>
		<div class="said" style:--name={Math.min(112, 488 / (Math.max(5, name.length) * 0.46))}>
			{#if thinker}<span class="drawing"><Emblem of={thinker.id} delay={1700} /></span>{/if}
			<p>{lead}</p>
			<h3>{name}</h3>
			<p class="kind">{note}</p>
			{#if thinker}<p>{thinker.because}</p>{/if}
		</div>
	</div>

	{#if stamps.length}
		<div class="post">
			<ul>
				{#each stamps as { author, book, name, note }, i (`${author ?? ''} ${book.title}`)}
					{@const face = author && faces.find((one) => one.name === author)}
					<li style="--i:{i};--tilt:{TILT[i % 4]}deg;--cloth:{papers[i]};--fit:{Math.min(1, 11.6 / name.length)};{two(papers[i])}">
						<svg viewBox="-1 -1 {STAMP.w + 2} {STAMP.h + 2}" aria-hidden="true"><path d={edge} fill="#fbfaff" /></svg>
						<div class="art">{#if face}<span class="duo"><img src={face.src} alt="" /></span>{:else}<span class="cover"><Cover src={resizeCover(book.coverUrl, 'M')} title={book.title} author={book.bookAuthor} eager /></span>{/if}</div>
						<b>{name}</b><small>{note}</small>
					</li>
				{/each}
			</ul>
			<span class="seal" aria-hidden="true"><svg viewBox="0 0 130 130"><path d={SEAL} fill={papers[0]} /><circle cx="65" cy="65" r="49" /></svg><span><Eye open={0} size={40} stroke={1.9} />{y.year}</span></span>
		</div>
	{/if}
	{#if thinker || stamps.length}<p class="credits">{credits}</p>{/if}
</div>

<style>
	/* Everything is as large as on the picture that is sent, where the page is 968 wide, times `--p`. */
	.poster {
		--p: min(calc(100cqw / 968), calc(100cqh / 1720));
		--many: 4;
		--stamp: 1.3;
		--high: 316;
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
		font: 400 calc(var(--p) * 436) / 0.72 var(--title);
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
		height: calc(var(--p) * 262);
		margin-top: calc(var(--p) * -86);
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
		background: linear-gradient(rgb(0 0 0 / 0.34), rgb(0 0 0 / 0) 10%, rgb(255 255 255 / 0.09) 55%, rgb(0 0 0 / 0.1)) var(--cloth);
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

	.middle {
		display: flex;
		align-items: center;
		gap: calc(var(--p) * 40);
	}
	.medal {
		position: relative;
		flex: none;
		width: calc(var(--p) * 430);
		aspect-ratio: 1;
	}
	.medal svg {
		position: absolute;
		inset: 0;
		overflow: visible;
	}
	.medal path {
		stroke-width: 9;
		stroke-linecap: round;
		stroke-dasharray: 1 2;
		animation: shine 0.5s calc(1.35s + var(--w) * 18ms) var(--ease) backwards;
	}
	.medal .still {
		stroke-width: 5;
		stroke-dasharray: none;
		opacity: 0.34;
		animation: none;
	}
	text {
		fill: rgb(255 255 255 / 0.8);
		font: 520 23px var(--ui);
		text-anchor: middle;
		dominant-baseline: central;
	}
	.face {
		position: absolute;
		inset: calc(50% - 50% * var(--face));
		border-radius: 50%;
		overflow: hidden;
		animation: grow-in 0.8s 1.1s var(--ease) backwards;
	}
	.face :global(.avatar) {
		width: 100%;
		height: 100%;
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
	.said {
		flex: 1;
		min-width: 0;
		animation: fade-in 0.7s 1.45s backwards;
	}
	.said p {
		font: 480 max(0.75rem, calc(var(--p) * 30)) / 1.3 var(--ui);
		color: rgb(255 255 255 / 0.8);
	}
	.said h3 {
		font: 420 calc(var(--p) * var(--name)) / 1.08 var(--title);
		letter-spacing: -0.04em;
		white-space: nowrap;
	}
	.said .kind {
		margin-block: calc(var(--p) * 4) calc(var(--p) * 12);
		font-size: max(0.8125rem, calc(var(--p) * 34));
		font-weight: 560;
		color: var(--ink);
	}
	.drawing {
		display: block;
		width: calc(var(--p) * 92);
		margin-bottom: calc(var(--p) * 10);
	}

	.post {
		--s: calc(var(--p) * var(--stamp));
		position: relative;
		width: fit-content;
		margin-inline: auto;
	}
	ul {
		display: flex;
		gap: calc(var(--p) * 37);
	}
	li {
		position: relative;
		width: calc(var(--s) * 214);
		height: calc(var(--s) * 268);
		padding: calc(var(--s) * 19);
		color: var(--dark);
		rotate: var(--tilt);
		filter: drop-shadow(0 calc(var(--p) * 9) calc(var(--p) * 9) rgb(0 0 0 / 0.36));
		animation: stuck 0.5s calc(1.7s + var(--i) * 0.13s) var(--ease) backwards;
	}
	li:nth-child(4) {
		display: none;
	}
	li > svg {
		position: absolute;
		inset: 0;
		z-index: -1;
	}
	li .art {
		display: grid;
		grid-template: 100% / 100%;
		place-items: center;
		height: calc(var(--s) * 174);
		background: var(--cloth);
	}
	.cover {
		width: 56%;
	}
	li b {
		display: block;
		margin-top: calc(var(--s) * 9);
		font: 440 calc(var(--s) * 27 * var(--fit)) / calc(var(--s) * 27) var(--title);
		letter-spacing: -0.02em;
		white-space: nowrap;
	}
	li small {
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
	.seal circle {
		fill: none;
		stroke: rgb(255 255 255 / 0.5);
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
			--p: min(calc(100cqw / 2060), calc(100cqh / 850));
			--many: 5;
			--high: 296;
			--stamp: 1;
			display: grid;
			grid-template: auto auto auto / calc(var(--p) * 968) calc(var(--p) * 968);
			align-content: center;
			gap: calc(var(--p) * 30) calc(var(--p) * 110);
			width: fit-content;
			max-height: none;
		}
		.front {
			grid-area: 1 / 1 / 4 / 1;
			align-self: center;
		}
		.mark:nth-child(5),
		li:nth-child(4) {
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
	@keyframes shine {
		from {
			stroke-dashoffset: 1;
			stroke-opacity: 0;
		}
	}
	@keyframes grow-in {
		from {
			opacity: 0;
			scale: 0.7;
		}
	}
	@keyframes stuck {
		from {
			opacity: 0;
			scale: 1.5;
		}
	}
</style>
