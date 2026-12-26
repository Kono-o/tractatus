import { prefersReducedMotion } from 'svelte/motion';
import type { Hint } from './components/Ahead.svelte';

/**
 * Going from one page to the next. The new page comes in from where it lies: sideways between the
 * places in the bar, up out of the page for something that was opened. A cover that was pressed is
 * carried over. All of it is transform and opacity, which a phone does without help from the page.
 */

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** The places in the bar, in the order they stand there. */
const place = (path: string) => (path === '/' ? 0 : path === '/books' ? 1 : path === '/search' ? 2 : /^\/(diary|shelf|lists|write)$/.test(path) ? 3 : -1);
const ROOMS = ['/diary', '/lists', '/shelf', '/write'];

/** How the new page should arrive, by where it lies from the old one. */
export function direction(from: string, to: string, back: boolean): { x: number; y: number } {
	const rooms = [ROOMS.indexOf(from), ROOMS.indexOf(to)];
	const [a, b] = rooms.every((r) => r >= 0) ? rooms : [place(from), place(to)];
	if (a >= 0 && b >= 0 && a !== b) return { x: Math.sign(b - a) * 28, y: 0 };
	return { x: 0, y: back ? -8 : 18 };
}

export function arrive(parts: Element[], { x, y }: { x: number; y: number }): void {
	if (prefersReducedMotion.current) return;
	for (const part of parts) {
		part.animate([{ opacity: 0, transform: `translate3d(${x}px, ${y}px, 0)` }, { opacity: 1, transform: 'none' }], { duration: x ? 300 : 340, easing: EASE });
	}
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
	drawn.style.cssText = 'position:relative;width:100%;height:100%;object-fit:cover';
	drawn.getContext('2d')?.drawImage(picture, 0, 0);
	copy.querySelector('img')?.replaceWith(drawn);
}

/** And sets it down in its place on the new one. */
export function setDown({ flier, from }: Carried, goal: () => HTMLElement | null | undefined): void {
	const there = goal();
	const to = there?.getBoundingClientRect();
	if (!there || !to || !seen(to)) return;
	Object.assign(flier.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${to.width}px`, height: `${to.height}px`, transformOrigin: '0 0' });
	document.body.append(flier);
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
