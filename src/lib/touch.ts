import { prefersReducedMotion } from 'svelte/motion';
import { prefs } from './stores/prefs.svelte';

/**
 * Small answers to what a hand does: a tick in the glass, a few sparks, a book that is seen going
 * where it was sent. None of it says anything that is not also written down, so it can be left out
 * for anyone who asked their device for less movement.
 */

const BEATS = { tick: 5, tap: 11, done: [12, 55, 20], wrong: [26, 60, 26] };

/** Felt more than noticed. Phones only, and only once the page has been touched. */
export function buzz(beat: keyof typeof BEATS): void {
	if (!prefs.buzz || prefersReducedMotion.current || !matchMedia('(pointer: coarse)').matches) return;
	if (navigator.userActivation?.hasBeenActive === false) return;
	navigator.vibrate?.(BEATS[beat]);
}

export type Sparks = 'hearts' | 'glints' | 'ink' | 'scraps';

interface Recipe {
	/** Drawn in a box of 24. */
	shape: string;
	inks: string[];
	many: number;
	size: [number, number];
	lasts: [number, number];
	/** Where one of them goes, `i` of `n`. */
	path: (i: number, n: number) => Keyframe[];
	ring?: boolean;
}

const between = (low: number, high: number) => low + Math.random() * (high - low);
const spin = (from: number, to: number) => `${between(from, to) * (Math.random() < 0.5 ? -1 : 1)}deg`;
/** Around the circle, a little unevenly. */
const around = (i: number, n: number, reach: number) => {
	const angle = ((i + between(-0.3, 0.3)) / n) * Math.PI * 2 - Math.PI / 2;
	return [Math.cos(angle) * reach, Math.sin(angle) * reach];
};
const at = (x: number, y: number) => `${x.toFixed(1)}px ${y.toFixed(1)}px`;

const RECIPES: Record<Sparks, Recipe> = {
	// They rise and sway, as warm things do.
	hearts: {
		shape: 'M2 9.5a5.5 5.5 0 0 1 9.6-3.7.56.56 0 0 0 .8 0A5.5 5.5 0 0 1 22 9.5c0 2.3-1.5 4-3 5.5l-5.5 5.3a2 2 0 0 1-3 0L5 15c-1.5-1.5-3-3.2-3-5.5',
		inks: ['heart', 'rose', 'heart', 'apricot'],
		many: 7,
		size: [7, 13],
		lasts: [750, 1150],
		ring: true,
		path: (i, n) => {
			const x = (i - (n - 1) / 2) * 9 + between(-4, 4);
			const y = -between(34, 72);
			return [
				{ translate: at(0, 0), scale: 0.2, opacity: 0 },
				{ translate: at(x * 0.7, y * 0.4), scale: 1, opacity: 1, rotate: spin(4, 14), offset: 0.3 },
				{ translate: at(x * 1.25, y * 0.75), opacity: 0.85, rotate: spin(4, 14), offset: 0.65 },
				{ translate: at(x, y), scale: 0.55, opacity: 0 }
			];
		}
	},
	glints: {
		shape: 'M12 0c.9 8 4 11.1 12 12-8 .9-11.1 4-12 12-.9-8-4-11.1-12-12 8-.9 11.1-4 12-12Z',
		inks: ['star', 'butter', 'star', 'apricot'],
		many: 9,
		size: [6, 13],
		lasts: [520, 900],
		path: (i, n) => {
			const [x, y] = around(i, n, between(18, 40));
			return [
				{ translate: at(x * 0.3, y * 0.3), scale: 0, opacity: 1 },
				{ translate: at(x * 0.85, y * 0.85), scale: 1, opacity: 1, rotate: spin(10, 40), offset: 0.42 },
				{ translate: at(x, y), scale: 0, opacity: 0.6, rotate: spin(40, 90) }
			];
		}
	},
	// Thrown from a pen: out, and then down.
	ink: {
		shape: 'M12 1c3.6 5.4 7.5 9.3 7.5 14a7.5 7.5 0 0 1-15 0C4.5 10.3 8.4 6.4 12 1Z',
		inks: ['lilac', 'sky', 'rose', 'lilac', 'ink'],
		many: 12,
		size: [5, 11],
		lasts: [700, 1050],
		path: (i, n) => {
			const [x, y] = around(i, n, between(26, 58));
			return [
				{ translate: at(0, 0), scale: 0.3, opacity: 1 },
				{ translate: at(x * 0.8, y * 0.9 - 14), scale: 1, opacity: 1, offset: 0.4 },
				{ translate: at(x * 1.1, y + 46), scale: 0.5, opacity: 0 }
			];
		}
	},
	// Torn paper, for the few things worth throwing some.
	scraps: {
		shape: 'm3 3 17-1 2 18-18 2Z',
		inks: ['lilac', 'butter', 'rose', 'sky', 'sage', 'apricot'],
		many: 26,
		size: [5, 10],
		lasts: [1300, 2100],
		path: () => {
			const x = between(-150, 150);
			const up = -between(70, 190);
			const turns = `${between(-1, 1).toFixed(2)} ${between(0.2, 1).toFixed(2)} ${between(-1, 1).toFixed(2)}`;
			return [
				{ translate: at(0, 0), scale: 0.3, opacity: 1, rotate: `${turns} 0deg`, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
				{ translate: at(x * 0.7, up), scale: 1, opacity: 1, rotate: `${turns} 260deg`, offset: 0.34, easing: 'cubic-bezier(0.4, 0, 0.8, 0.6)' },
				{ translate: at(x, up + between(150, 240)), scale: 0.9, opacity: 0, rotate: `${turns} 760deg` }
			];
		}
	}
};

/** What is drawn over the page has to go inside an open dialog, or it would be under it. */
const top = () => [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;

/** A few of something, from the middle of what was touched. */
export function spark(from: Element | null | undefined, kind: Sparks): void {
	if (!from || prefersReducedMotion.current || document.hidden) return;
	const box = from.getBoundingClientRect();
	if (!box.width) return;
	const { shape, inks, many, size, lasts, path, ring } = RECIPES[kind];
	const layer = document.createElement('span');
	layer.className = 'sparks';
	layer.setAttribute('aria-hidden', 'true');
	layer.style.left = `${box.x + box.width / 2}px`;
	layer.style.top = `${box.y + box.height / 2}px`;
	layer.innerHTML = `<svg viewBox="0 0 24 24"><path d="${shape}"/></svg>`.repeat(many) + (ring ? '<i></i>' : '');
	top().append(layer);

	const going = [...layer.querySelectorAll('svg')].map((bit, i) => {
		const across = between(...size);
		bit.style.width = `${across}px`;
		bit.style.color = `var(--${inks[i % inks.length]})`;
		return bit.animate(path(i, many), { duration: between(...lasts), delay: kind === 'hearts' ? i * 38 : 0, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'both' });
	});
	const circle = layer.querySelector('i')?.animate([{ scale: 0.3, opacity: 0.7 }, { scale: 1, opacity: 0 }], { duration: 620, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'both' });
	if (circle) going.push(circle);
	void Promise.allSettled(going.map((one) => one.finished)).then(() => layer.remove());
}

/** Throws something from one place to another, over the page: it swells out of the first and is swallowed by the second. */
export async function toss(what: HTMLElement | undefined, from: Element, to: Element | undefined): Promise<void> {
	if (!what || !to || prefersReducedMotion.current) return;
	const [a, b] = [from.getBoundingClientRect(), to.getBoundingClientRect()];
	const [w, h] = [what.offsetWidth / 2, what.offsetHeight / 2];
	const [x1, y1, x2, y2] = [a.x + a.width / 2 - w, a.y + a.height / 2 - h, b.x + b.width / 2 - w, Math.max(b.y, 0) + 110 - h];
	const steps = 18;
	const frames = Array.from({ length: steps + 1 }, (_, i): Keyframe => {
		const t = i / steps;
		// A bow to the side, or it would only look like something being pushed.
		const side = Math.sin(Math.PI * t) * Math.min(90, 40 + Math.abs(x2 - x1) * 0.1);
		return {
			transform: `translate3d(${(x1 + (x2 - x1) * t + side).toFixed(1)}px, ${(y1 + (y2 - y1) * t - Math.sin(Math.PI * t) * 34).toFixed(1)}px, 0) rotate(${(Math.sin(Math.PI * t) * 16).toFixed(1)}deg) scale(${(t < 0.25 ? 0.3 + t * 3 : 1.05 - (t - 0.25) * 0.75).toFixed(3)})`,
			opacity: t < 0.12 ? t / 0.12 : t > 0.88 ? (1 - t) / 0.12 : 1
		};
	});
	what.style.visibility = 'visible';
	await what.animate(frames, { duration: 760, easing: 'cubic-bezier(0.4, 0.05, 0.4, 1)' }).finished.catch(() => {});
	what.style.visibility = '';
}

/** The way to the library, in whichever bar this screen has. */
const library = () =>
	[...document.querySelectorAll<HTMLElement>('.tabbar a[href="/diary"], header nav a[href="/diary"]')].find((a) => a.getBoundingClientRect().width > 0);

/** A book put on the shelf is seen going there: its cover leaves the page and drops into the library. */
export function shelve(from: Element | null | undefined): void {
	const cover = from?.closest('article, li, .layout')?.querySelector<HTMLElement>('span.cover');
	const goal = library();
	if (!cover || !goal || prefersReducedMotion.current) return;
	const start = cover.getBoundingClientRect();
	const mark = goal.querySelector('svg') ?? goal;
	const end = mark.getBoundingClientRect();
	if (!start.width || start.bottom < 0 || start.top > innerHeight) return;

	const flier = cover.cloneNode(true) as HTMLElement;
	flier.classList.add('flier');
	flier.setAttribute('aria-hidden', 'true');
	// A copied picture is fetched again and misses the first frames, so what is on screen is drawn over.
	const picture = cover.querySelector('img');
	const drawn = document.createElement('canvas');
	if (picture?.complete && picture.naturalWidth > 4) {
		[drawn.width, drawn.height] = [picture.naturalWidth, picture.naturalHeight];
		drawn.style.cssText = 'position:relative;width:100%;height:100%;object-fit:cover';
		drawn.getContext('2d')?.drawImage(picture, 0, 0);
		flier.querySelector('img')?.replaceWith(drawn);
	}
	Object.assign(flier.style, { left: `${start.x}px`, top: `${start.y}px`, width: `${start.width}px` });
	document.body.append(flier);

	const [dx, dy] = [end.x + end.width / 2 - start.x - start.width / 2, end.y + end.height / 2 - start.y - start.height / 2];
	const small = 16 / start.width;
	// Up and over, not straight across, but never out of the window.
	const crest = dy < 0 ? dy * 1.1 : -Math.min(120, 40 + Math.abs(dx) * 0.12);
	const steps = 16;
	const frames = Array.from({ length: steps + 1 }, (_, i): Keyframe => {
		const t = i / steps;
		const y = 2 * (1 - t) * t * crest + t * t * dy;
		return { translate: at(dx * t, y), scale: 1 + (small - 1) * t * t, rotate: `${(dx < 0 ? -1 : 1) * 16 * Math.sin(Math.PI * t)}deg`, opacity: t > 0.9 ? 0.2 : 1 };
	});
	const flight = flier.animate(frames, { duration: Math.min(820, 480 + Math.hypot(dx, dy) * 0.35), easing: 'cubic-bezier(0.45, 0.05, 0.6, 1)' });
	flight.finished
		.then(() => {
			mark.animate([{ scale: 1 }, { scale: 1.38, offset: 0.35 }, { scale: 0.94, offset: 0.7 }, { scale: 1 }], { duration: 480, easing: 'ease-out' });
			buzz('tap');
		})
		.catch(() => {})
		.finally(() => flier.remove());
}
