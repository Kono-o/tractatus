/**
 * The eye that is our mark, on a 24 by 24 square: one line, the same thickness everywhere, and the same
 * gap between the iris and the lids as between the lashes and the lid. Open, the lids meet; shut, the
 * upper lid folds down onto the stationary lower lid.
 */
export const STROKE = 1.9;
export const LID = 'M2.1 12C2.1 11.7 2.2 11.38 2.35 11.1C4.28 7.57 7.98 5.38 12 5.38C16.02 5.38 19.72 7.57 21.65 11.1C21.8 11.38 21.9 11.7 21.9 12';
export const UNDER = 'M2.1 12C2.1 12.3 2.2 12.62 2.35 12.9C4.28 16.43 7.98 18.62 12 18.62C16.02 18.62 19.72 16.43 21.65 12.9C21.8 12.62 21.9 12.3 21.9 12';
/** Where both lids are when it is shut. Command for command the same as they are open, so one can turn into the other. */
export const SHUT = UNDER;
export const IRIS = 3.3;
export const LASHES = ['M2.77 17.88 1.43 19.36', 'M8.66 20.85 8.18 22.65', 'M15.34 20.85 15.82 22.65', 'M21.23 17.88 22.57 19.36'];

/** A lid part of the way between two of the shapes above: 0 is the first, 1 the second. */
export function between(from: string, to: string, t: number): string {
	const there = to.match(/-?[\d.]+/g)!;
	let i = 0;
	return from.replace(/-?[\d.]+/g, (n) => (+n + (+there[i++] - +n) * t).toFixed(2));
}

/** The eye standing still, as SVG, to be put where there is a stroke colour. */
export const eye = (open: boolean): string =>
	`<g fill="none" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round">${open ? `<path d="${LID}${UNDER}"/><circle cx="12" cy="12" r="${IRIS}"/>` : `<path d="${SHUT}${LASHES.join('')}"/>`}</g>`;
