/** Binding cloth for books without a picture, and for spines: paper, then the ink printed on it. */
const CLOTHS = [
	['#b7d5ee', '#1f3f5c'],
	['#cfc5f3', '#38305f'],
	['#c0dcc0', '#264a30'],
	['#f6cfb3', '#6b3424'],
	['#f0e2ac', '#57481c'],
	['#f3c1cb', '#662c44'],
	['#2f5273', '#dcebf8'],
	['#4a4180', '#e8e2fb'],
	['#35593f', '#dfeedd'],
	['#7d3b55', '#fbe2e8']
];

/** How large a title may be set, as a share of the cover's width, so that its longest word stays whole. */
export const fit = (title: string) => Math.min(0.13, 1.14 / Math.max(...title.split(/[\s-]+/).map((word) => word.length)));

/** What can be stamped on the front. They are drawn in stamps.css. */
const STAMPS = ['frame', 'sun', 'waves', 'plate', 'quarter', 'bands', 'moons', 'rays'] as const;
export type Stamp = (typeof STAMPS)[number];

/** A title keeps its colour and its stamp wherever it appears. */
export function cloth(title: string): { paper: string; ink: string; pale: string; deep: string; stamp: Stamp } {
	let hash = 0;
	for (const ch of title) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x9e3779b1);
	hash ^= hash >>> 15;
	const at = (hash >>> 0) % CLOTHS.length;
	const [paper, ink] = CLOTHS[at];
	const [pale, deep] = at < 6 ? [paper, ink] : [ink, paper];
	return { paper, ink, pale, deep, stamp: STAMPS[(Math.imul(hash, 0x85ebca6b) >>> 13) % STAMPS.length] };
}
