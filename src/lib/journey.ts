import { prefersReducedMotion } from 'svelte/motion';
import { come } from './motion';
import type { Hint } from './components/Ahead.svelte';

/**
 * Going from one page to the next. The new page comes in from where it lies: sideways between the
 * places in the bar, up out of the page for something that was opened. A cover that was pressed is
 * carried over. All of it is transform and opacity, which a phone does without help from the page.
 */

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** The places in the bar, in the order they stand there. */
const place = (path: string) => (path === '/' ? 0 : path === '/books' ? 1 : path === '/search' ? 2 : /^\/(diary|shelf|lists|write|stats)$/.test(path) ? 3 : -1);
const ROOMS = ['/diary', '/lists', '/shelf', '/write', '/stats'];

/** How the new page should arrive, by where it lies from the old one. `mine` is the reader's own page, the first room of their library. */
export function direction(from: string, to: string, back: boolean, mine?: string): { x: number; y: number } {
	const rooms = [from, to].map((path) => (path === mine ? 0 : ROOMS.indexOf(path) + 1 || -1));
	const [a, b] = rooms.every((r) => r >= 0) ? rooms : [place(from), place(to)];
	if (a >= 0 && b >= 0 && a !== b) return { x: Math.sign(b - a) * 44, y: 0 };
	return { x: 0, y: back ? -12 : 26 };
}

/** The new page, a piece at a time from the top. Going back is quicker: all of it has been seen before. */
export function arrive(stage: Element, { x, y }: { x: number; y: number }): void {
	come(stage, { x, y, gap: y < 0 ? 10 : 20, duration: y < 0 ? 300 : 420, dim: 0.3 });
}

/** What was a placeholder a moment ago is the page itself. The name and the picture that were known stay where they are, and the rest comes in around them. */
export function bloom(stage: Element, known: boolean): void {
	come(stage, { y: 8, gap: 14, duration: 320, dim: 0.3, but: known ? 'h1, .hero, .jacket' : '' });
}

/** Reads off a pressed link what the page behind it will need. */
export function hintFrom(pressed: Element | null): Hint {
	const link = pressed?.closest('a');
	if (!link) return {};
	const row = link.closest('article, li') ?? link;
	const cover = (link.querySelector('span.cover') ?? row.querySelector('span.cover')) as HTMLElement | null;
	const face = (link.querySelector('.avatar') ?? row.querySelector('.avatar')) as HTMLElement | null;
	const image = cover?.querySelector('img');
	const art = row.querySelector<HTMLImageElement>('.essay-cover img');
	return {
		title: cover?.dataset.title || row.querySelector('h2, h3')?.textContent?.trim() || undefined,
		author: cover?.dataset.author || undefined,
		cover: image?.complete && image.naturalWidth > 4 ? image.currentSrc : null,
		seed: face?.dataset.seed,
		picture: face?.querySelector('img')?.src,
		art: art?.complete && art.naturalWidth > 4 ? { url: art.currentSrc, at: art.style.objectPosition } : undefined
	};
}

export interface Carried {
	flier: HTMLElement;
	from: DOMRect;
}

const seen = (box: DOMRect) => box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;

/** Picks a cover up off the page before the page goes. */
export function pick(cover: HTMLElement | null | undefined): Carried | null {
	if (!cover || prefersReducedMotion.current) return null;
	const from = cover.getBoundingClientRect();
	if (!seen(from)) return null;
	const flier = cover.cloneNode(true) as HTMLElement;
	flier.classList.add('flier');
	// Off the page of the book its pages come along.
	flier.classList.remove('bare');
	flier.setAttribute('aria-hidden', 'true');
	keepPicture(cover, flier);
	return { flier, from };
}

/** A copied picture is fetched again and misses the first frames, so what is on screen is drawn over. */
export function keepPicture(cover: HTMLElement, copy: HTMLElement): void {
	const picture = cover.querySelector('img');
	if (!picture?.complete || picture.naturalWidth < 5) return;
	const drawn = document.createElement('canvas');
	[drawn.width, drawn.height] = [picture.naturalWidth, picture.naturalHeight];
	drawn.getContext('2d')?.drawImage(picture, 0, 0);
	copy.querySelector('img')?.replaceWith(drawn);
}

/** And sets it down in its place on the new one. */
export function setDown({ flier, from }: Carried, goal: () => HTMLElement | null | undefined): void {
	const there = goal();
	const to = there?.getBoundingClientRect();
	if (!there || !to || !seen(to)) return;
	Object.assign(flier.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${to.width}px`, height: `${to.height}px`, transformOrigin: '0 0' });
	// Under an open dialog it would not be seen.
	(there.closest('dialog') ?? document.body).append(flier);
	document.documentElement.classList.add('carrying');
	const flight = flier.animate(
		[{ transform: `translate3d(${from.x - to.x}px, ${from.y - to.y}px, 0) scale(${from.width / to.width}, ${from.height / to.height})` }, { transform: 'none' }],
		{ duration: 420, easing: EASE }
	);
	void flight.finished.catch(() => {}).then(() => {
		document.documentElement.classList.remove('carrying');
		// What it stands in for may still be on its way in.
		flier.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }).finished.catch(() => {}).then(() => flier.remove());
	});
}
