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

/**
 * Sets them out over as few shelves as they need, each as tall as `most` at the most. `faced` says which
 * would rather show their front: they do, as long as there is room for it. With `fixed` they are that tall,
 * and there are as many shelves as that takes. A few that leave much of theirs empty are taller.
 */
export function shelve<T extends Shelved>(books: readonly T[], w: number, h: number, { most = 176, gap = 20, faced = () => false, rows: fixed, centred = false, high: set }: { most?: number; gap?: number; faced?: (book: T, i: number) => boolean; rows?: number; centred?: boolean; high?: number } = {}): { high: number; rows: Place<T>[][] } {
	const wide = (book: T, i: number, high: number) => (faced(book, i) ? high * 0.9 * 0.667 + high * 0.05 : girth(book.pageCount) * high);
	for (let rows = fixed ?? 1; ; rows++) {
		let high = set ?? Math.min(most, h / rows - gap);
		const sum = (high: number) => books.reduce((sum, book, i) => sum + wide(book, i, high), 0);
		if (set && rows === 1) high *= Math.min(TALLER, Math.max(1, (w - high * 0.4) / Math.max(1, sum(high))));
		const all = sum(high);
		// A little is always lost at the end of each.
		if (!fixed && all > rows * (w - high * 0.22) && (set || high > 26)) continue;
		const room = rows * (w - high * 0.12);
		// Too many are pressed together a little, and where there is room to spare they are thicker.
		const share = Math.min(1, room / all);
		const fronts = books.reduce((sum, book, i) => sum + (faced(book, i) ? wide(book, i, high) : 0), 0);
		const more = share < 1 || centred ? share : Math.min(1.1, Math.max(1, (room - high * 0.3 * rows - fronts) / Math.max(1, all - fronts)));
		const each = (fronts * share + (all - fronts) * more) / rows;
		const out: Place<T>[][] = Array.from({ length: rows }, () => []);
		let [row, x, before] = [0, 0, 0];
		books.forEach((book, i) => {
			const front = faced(book, i);
			const wd = wide(book, i, high) * (front ? share : more);
			if (row < rows - 1 && (x + wd > w || before + wd / 2 > each * (row + 1))) [row, x] = [row + 1, 0];
			out[row].push({ book, x: front ? x + high * 0.025 * share : x, w: front ? wd - high * 0.05 * share : wd, h: front ? ((wd - high * 0.05 * share) * 3) / 2 : high * dress(book.title).tall, faced: front, lean: 0 });
			x += wd;
			before += wd;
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
