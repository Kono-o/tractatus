/** Binding cloth for books without a picture, and for spines: paper, then the ink printed on it. */
const CLOTHS = [
	['#3ba0ff', '#04213f'],
	['#9a78ff', '#190b45'],
	['#2fcf74', '#04301a'],
	['#ff8a3c', '#421600'],
	['#ffc52b', '#3d2a00'],
	['#ff6aa3', '#470521'],
	['#0c4399', '#cfe6ff'],
	['#4524b8', '#e3d9ff'],
	['#04603f', '#c6f7d8'],
	['#96104a', '#ffd5e4']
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
