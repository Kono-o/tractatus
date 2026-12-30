import { dress, girth } from './spine';

/** How books stand on shelves, for the page and for a picture of it alike. */

export interface Shelved {
	title: string;
	pageCount?: number | null;
}
export interface Place<T> {
	book: T;
	/** From the left, and up from the board it stands on. */
	x: number;
	w: number;
	h: number;
	/** Its front is shown and not its back. */
	faced: boolean;
	/** It leans on the one before it, in degrees. */
	lean: number;
}
/** How much taller than asked for they may be when there are few of them. */
const TALLER = 1.35;

/** How far they are pressed together so that a few need no shelf of their own, and how much thicker they may be where there is room. */
const [TIGHT, LOOSE] = [0.88, 1.1];

/**
 * Sets them out over as few shelves as they need, each as tall as `most` at the most: one is full before the
 * next begins. `faced` says which would rather show their front: they do, as long as there is room for it.
 * With `high` they are that tall, and there are as many shelves as that takes. A few that leave much of
 * theirs empty are taller. When `centred`, every shelf has about as much on it.
 */
export function shelve<T extends Shelved>(books: readonly T[], w: number, h: number, { most = 176, gap = 20, faced = () => false, rows: fixed, centred = false, high: set }: { most?: number; gap?: number; faced?: (book: T, i: number) => boolean; rows?: number; centred?: boolean; high?: number } = {}): { high: number; rows: Place<T>[][] } {
	const wide = (book: T, i: number, high: number) => (faced(book, i) ? high * 0.9 * 0.667 + high * 0.05 : girth(book.pageCount) * high);
	for (let rows = fixed ?? 1; ; rows++) {
		let high = set ?? Math.min(most, h / rows - gap);
		const sum = (high: number) => books.reduce((sum, book, i) => sum + wide(book, i, high), 0);
		if (set && rows === 1) high *= Math.min(TALLER, Math.max(1, (w - high * 0.4) / Math.max(1, sum(high))));
		/** How wide each is at that scale. A front is never wider than it is. */
		const widths = (scale: number) => books.map((book, i) => wide(book, i, high) * (faced(book, i) ? Math.min(1, scale) : scale));
		/** Where every shelf ends when each is filled before the next. Null when that takes more of them. */
		const filled = (scale: number): number[] | null => {
			const ends: number[] = [];
			let x = 0;
			for (const [i, wd] of widths(scale).entries()) {
				if (x && x + wd > w) [x] = [0, ends.push(i)];
				x += wd;
			}
			return x > w || ends.length >= rows ? null : ends;
		};
		const all = sum(high);
		let scale = Math.min(1, (rows * (w - high * 0.12)) / all);
		let ends: number[] | null = null;
		if (centred) {
			// A little is always lost at the end of each.
			if (!fixed && all > rows * (w - high * 0.22) && (set || high > 26)) continue;
			let before = 0;
			ends = [];
			let x = 0;
			for (const [i, wd] of widths(scale).entries()) {
				if (ends.length < rows - 1 && (x + wd > w || before + wd / 2 > ((all * scale) / rows) * (ends.length + 1))) [x] = [0, ends.push(i)];
				x += wd;
				before += wd;
			}
		} else {
			for (scale = LOOSE; scale >= TIGHT && !ends; scale -= 0.02) ends = filled(scale);
			if (ends) scale += 0.02;
			else if (!fixed && (set || high > 26)) continue;
			// So many that there is no room for all of them as they are.
			else for (scale = TIGHT; !ends; scale *= 0.96) if ((ends = filled(scale))) break;
		}
		const each = widths(scale);
		const out: Place<T>[][] = Array.from({ length: rows }, () => []);
		let [row, x] = [0, 0];
		books.forEach((book, i) => {
			if (ends[row] === i) [row, x] = [row + 1, 0];
			const [front, wd] = [faced(book, i), each[i]];
			const spare = front ? high * 0.05 * Math.min(1, scale) : 0;
			out[row].push({ book, x: x + spare / 2, w: wd - spare, h: front ? ((wd - spare) * 3) / 2 : high * dress(book.title).tall, faced: front, lean: 0 });
			x += wd;
		});
		for (const places of out) {
			const last = places.at(-1);
			if (centred && last) {
				const move = (w - last.x - last.w) / 2;
				for (const place of places) place.x += move;
				continue;
			}
			if (!last || last.faced || places.length < 3) continue;
			// The last one leans on the rest when there is room for it to.
			const lean = 7 + dress(last.book.title).luck * 5;
			const needs = Math.sin((lean * Math.PI) / 180) * last.h;
			if (last.x + last.w + needs < w) {
				last.lean = -lean;
				last.x += needs;
			}
		}
		return { high, rows: out.filter((places) => places.length) };
	}
}
