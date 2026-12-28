/** Binding cloth for books without a picture, and for spines: paper, then the ink printed on it. */
const CLOTHS = [
	['#3ba0ff', '#04213f'],
	['#9a86ff', '#160b45'],
	['#2fcf74', '#04301a'],
	['#6f8cff', '#07134a'],
	['#27b3de', '#042b3a'],
	['#cdd2ff', '#1a1c5c'],
	['#0c4399', '#cfe6ff'],
	['#4524b8', '#e3d9ff'],
	['#04603f', '#c6f7d8'],
	['#0a4f66', '#c6f0fa']
];

/** How large a title may be set, as a share of the cover's width, so that its longest word stays whole. */
export const fit = (title: string) => Math.min(0.13, 1.08 / Math.max(...title.split(/[\s-]+/).map((word) => word.length)));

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
